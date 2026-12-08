// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { darkTheme } from '../../apps/desktop/src/theme';
import {
  ContractBudgetChip,
  budgetSeverity,
} from '../../apps/desktop/src/components/timetracker/ContractBudgetChip';
import type { DashboardActiveContractPayload } from '@watchtower/shared/ipcContract.js';

function budget(mdsUsed: number, mdLimit: number, projected: number | null): DashboardActiveContractPayload {
  return {
    projectId: 6,
    projectName: 'Spot',
    projectColor: '#ef5350',
    groupProjects: [
      { id: 6, name: 'Spot', color: '#ef5350', archived: false },
      { id: 1, name: 'PPS', color: '#1976d2', archived: true },
    ],
    limitDate: { date: '2026-12-31', kind: 'projected' },
    contract: {
      rateId: 17,
      projectId: 6,
      effectiveFrom: '2026-07-01',
      endDate: '2026-12-31',
      hoursPerDay: 8,
      mdLimit,
      minutesLogged: mdsUsed * 480,
      mdsUsed,
      mdsRemaining: mdLimit - mdsUsed,
      elapsedWorkdays: 108,
      totalWorkdays: 116,
      workdaysRemaining: 8,
      projectedTotalMds: projected,
      isActive: true,
      isCompleted: false,
    },
  };
}

describe('ContractBudgetChip', () => {
  it('names every project in the pool and shows used / limit / left', () => {
    render(
      <ThemeProvider theme={darkTheme}>
        <ContractBudgetChip budget={budget(103.6, 111, 111.2)} />
      </ThemeProvider>,
    );
    const chip = screen.getByTestId('contract-budget-chip');
    expect(chip.textContent).toContain('Spot + PPS');
    expect(chip.textContent).toContain('103.6 / 111 MD');
    expect(chip.textContent).toContain('7.4 left');
  });

  it('shows how far over the limit once it is crossed', () => {
    render(
      <ThemeProvider theme={darkTheme}>
        <ContractBudgetChip budget={budget(113, 111, 120)} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('contract-budget-chip').textContent).toContain('2 over');
  });

  it('uses the dashboard thresholds: 80 % amber, 95 % red', () => {
    expect(budgetSeverity(79, 100)).toBe('success');
    expect(budgetSeverity(80, 100)).toBe('warning');
    expect(budgetSeverity(95, 100)).toBe('error');
  });
});
