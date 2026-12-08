import { Box, Stack, Tooltip, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import type { DashboardActiveContractPayload } from '@watchtower/shared/ipcContract.js';
import { formatDateCz } from '../../util/format';

/** Same thresholds as the dashboard's ContractStatusCard: 80 % amber, 95 % red. */
export function budgetSeverity(used: number, limit: number): 'success' | 'warning' | 'error' {
  const pct = limit > 0 ? (used / limit) * 100 : 0;
  return pct >= 95 ? 'error' : pct >= 80 ? 'warning' : 'success';
}

function md(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/** Compact MD budget readout for the task grid toolbar. */
export function ContractBudgetChip({ budget }: { budget: DashboardActiveContractPayload }) {
  const theme = useTheme();
  const { contract, groupProjects, limitDate } = budget;
  const limit = contract.mdLimit ?? 0;
  const left = contract.mdsRemaining ?? 0;
  const projected = contract.projectedTotalMds;
  const over = projected != null ? projected - limit : null;
  // A projected overrun is a problem even before 80 % is used.
  const severity =
    over != null && over > 0.5 && budgetSeverity(contract.mdsUsed, limit) === 'success'
      ? 'warning'
      : budgetSeverity(contract.mdsUsed, limit);
  const color = theme.palette[severity].main;
  const names = groupProjects.map((p) => p.name).join(' + ');

  const tooltip = [
    `${names}: ${md(contract.mdsUsed)} of ${md(limit)} MD used`,
    projected != null ? `Projected ${md(projected)} MD at contract end` : null,
    limitDate?.kind === 'reached'
      ? `Limit reached on ${formatDateCz(limitDate.date)}`
      : limitDate?.kind === 'projected'
        ? `At the current pace the limit is hit on ${formatDateCz(limitDate.date)} (red line in the grid)`
        : null,
    contract.endDate ? `Contract ends ${formatDateCz(contract.endDate)}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <Tooltip title={<Box sx={{ whiteSpace: 'pre-line' }}>{tooltip}</Box>}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={0.75}
        data-testid="contract-budget-chip"
        sx={{
          px: 1.25,
          py: 0.5,
          borderRadius: 999,
          border: 1,
          borderColor: alpha(color, 0.5),
          bgcolor: alpha(color, 0.1),
          maxWidth: 380,
        }}
      >
        <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: color, flexShrink: 0 }} />
        <Typography variant="caption" sx={{ fontWeight: 600 }} noWrap>
          {names}
        </Typography>
        <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums' }} noWrap>
          {md(contract.mdsUsed)} / {md(limit)} MD
        </Typography>
        <Typography
          variant="caption"
          sx={{ color, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
          noWrap
        >
          {left > 0 ? `${md(left)} left` : `${md(-left)} over`}
        </Typography>
        {over != null && over > 0.5 && left > 0 && (
          <Typography variant="caption" sx={{ color: theme.palette.error.main }} noWrap>
            · +{md(over)} projected
          </Typography>
        )}
      </Stack>
    </Tooltip>
  );
}
