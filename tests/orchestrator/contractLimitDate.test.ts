import { describe, it, expect, beforeEach } from 'vitest';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { runMigrations, type SqliteLike } from '../../orchestrator/db/migrations.js';
import { ProjectsRepo } from '../../orchestrator/db/repositories/projects.js';
import { EpicsRepo } from '../../orchestrator/db/repositories/epics.js';
import { TasksRepo } from '../../orchestrator/db/repositories/tasks.js';
import { WorklogsRepo } from '../../orchestrator/db/repositories/worklogs.js';
import { DaysOffRepo } from '../../orchestrator/db/repositories/daysOff.js';
import { ProjectRatesRepo } from '../../orchestrator/db/repositories/projectRates.js';
import { ContractStatusService } from '../../orchestrator/db/contractStatus.js';

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');

function freshDb(): SqliteLike {
  const dbPath = path.join(mkdtempSync(path.join(tmpdir(), 'wt-')), 'data.db');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON');
  runMigrations(db as unknown as SqliteLike);
  return db as unknown as SqliteLike;
}

// June 2026 has no Czech public holidays; Jun 1 is a Monday.
const TODAY = '2026-06-05';
const FIRST_WEEK = ['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05'];

describe('ContractStatusService.limitDate', () => {
  let db: SqliteLike;
  let projects: ProjectsRepo;
  let rates: ProjectRatesRepo;
  let svc: ContractStatusService;

  beforeEach(() => {
    db = freshDb();
    projects = new ProjectsRepo(db);
    rates = new ProjectRatesRepo(db);
    svc = new ContractStatusService(db);
  });

  function taskFor(projectId: number): number {
    const e = new EpicsRepo(db).create({ projectId, name: 'E' });
    return new TasksRepo(db).create({ epicId: e.id, number: 'T-1', title: 'T' }).id;
  }

  function logOneMdPerDay(taskId: number, dates: string[]): void {
    const wl = new WorklogsRepo(db);
    for (const workDate of dates) wl.create({ taskId, workDate, minutes: 480 });
  }

  function soloContract(mdLimit: number) {
    const p = projects.create({ name: 'P', kind: 'work' });
    const rate = rates.create({
      projectId: p.id,
      effectiveFrom: '2026-06-01',
      endDate: '2026-06-30',
      rateType: 'daily',
      rateAmount: 10000,
      hoursPerDay: 8,
      mdLimit,
    });
    return { projectId: p.id, rate };
  }

  function limitFor(rate: ReturnType<ProjectRatesRepo['create']>) {
    return svc.limitDate(rate, svc.forRate(rate, TODAY), TODAY);
  }

  it('projects the workday the burn rate crosses the limit', () => {
    const { projectId, rate } = soloContract(10);
    logOneMdPerDay(taskFor(projectId), FIRST_WEEK);
    // 5 MD in 5 workdays → 1 MD/day; 5 left → 5th workday after today.
    expect(limitFor(rate)).toEqual({ date: '2026-06-12', kind: 'projected' });
  });

  it('skips days off when projecting', () => {
    const { projectId, rate } = soloContract(10);
    logOneMdPerDay(taskFor(projectId), FIRST_WEEK);
    new DaysOffRepo(db).upsert({ date: '2026-06-10', kind: 'vacation' });
    expect(limitFor(rate)).toEqual({ date: '2026-06-15', kind: 'projected' });
  });

  it('returns null when the projection stays inside the limit', () => {
    const { projectId, rate } = soloContract(100);
    logOneMdPerDay(taskFor(projectId), FIRST_WEEK);
    expect(limitFor(rate)).toBeNull();
  });

  it('returns null without an MD limit', () => {
    const p = projects.create({ name: 'P', kind: 'work' });
    const rate = rates.create({
      projectId: p.id,
      effectiveFrom: '2026-06-01',
      endDate: '2026-06-30',
      rateType: 'daily',
      rateAmount: 10000,
      hoursPerDay: 8,
    });
    logOneMdPerDay(taskFor(p.id), FIRST_WEEK);
    expect(limitFor(rate)).toBeNull();
  });

  it('returns the actual day the limit was crossed', () => {
    const { projectId, rate } = soloContract(3);
    logOneMdPerDay(taskFor(projectId), FIRST_WEEK);
    expect(limitFor(rate)).toEqual({ date: '2026-06-03', kind: 'reached' });
  });

  it('pools a shared contract, archived members included', () => {
    const a = projects.create({ name: 'A', kind: 'work' });
    const b = projects.create({ name: 'B', kind: 'work' });
    const {
      rows: [rateA],
    } = rates.createGroup(
      {
        effectiveFrom: '2026-06-01',
        endDate: '2026-06-30',
        rateType: 'daily',
        rateAmount: 10000,
        hoursPerDay: 8,
        mdLimit: 3,
      },
      [a.id, b.id],
    );
    logOneMdPerDay(taskFor(a.id), ['2026-06-01', '2026-06-02']);
    logOneMdPerDay(taskFor(b.id), ['2026-06-03']);
    projects.archive(b.id, true);
    expect(limitFor(rateA!)).toEqual({ date: '2026-06-03', kind: 'reached' });
  });
});
