import { useEffect, useMemo, useState } from 'react';
import type { DashboardActiveContractPayload } from '@watchtower/shared/ipcContract.js';
import { invoke } from './ipc';

function todayYmd(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Active contracts with an MD limit that cover any of `projectIds` (all of
 * them when the list is empty). Re-fetches whenever `reloadKey` changes, so a
 * caller passes its own data object to refresh after worklog edits.
 */
export function useContractBudgets(
  projectIds: number[],
  reloadKey: unknown,
): DashboardActiveContractPayload[] {
  const [budgets, setBudgets] = useState<DashboardActiveContractPayload[]>([]);

  useEffect(() => {
    let cancelled = false;
    // Silent: the chip is a side signal, a failed fetch just hides it.
    void invoke('contracts:budgets', { todayDate: todayYmd() }, { silent: true })
      .then((r) => {
        if (!cancelled) setBudgets(Array.isArray(r?.budgets) ? r.budgets : []);
      })
      .catch(() => {
        if (!cancelled) setBudgets([]);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const idsKey = projectIds.join(',');
  return useMemo(() => {
    const wanted = new Set(projectIds);
    return budgets.filter(
      (b) =>
        b.contract.mdLimit != null &&
        (wanted.size === 0 || b.groupProjects.some((p) => wanted.has(p.id))),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budgets, idsKey]);
}
