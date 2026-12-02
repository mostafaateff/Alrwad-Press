import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Chip,
  LinearProgress,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import RemoveCircleOutlineRounded from '@mui/icons-material/RemoveCircleOutlineRounded';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { ErrorState } from '../../components/States';
import { useGetCashMovementsQuery, useGetTreasuryAccountsQuery } from '../../services/treasuryApi';
import { formatDate, formatMoney } from '../../utils/format';
import { CashEntryDialog } from './TreasuryDialogs';

type Period = 'month' | 'lastMonth' | 'year';

const range = (p: Period) => {
  const now = dayjs();
  if (p === 'lastMonth') {
    const m = now.subtract(1, 'month');
    return { from: m.startOf('month').format('YYYY-MM-DD'), to: m.endOf('month').format('YYYY-MM-DD') };
  }
  if (p === 'year') return { from: now.startOf('year').format('YYYY-MM-DD'), to: now.format('YYYY-MM-DD') };
  return { from: now.startOf('month').format('YYYY-MM-DD'), to: now.format('YYYY-MM-DD') };
};

const SALARIES_KEY = '__salaries__';

export default function ExpensesPage() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>('month');
  const [selected, setSelected] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const { from, to } = range(period);
  const { data = [], isLoading, isError, refetch } = useGetCashMovementsQuery({ accountId: null, from, to });
  const { data: accounts = [] } = useGetTreasuryAccountsQuery();

  // Advances are excluded on purpose: they are money owed back, not an expense.
  const expenses = useMemo(() => data.filter((m) => m.kind === 'expense' || m.kind === 'salary'), [data]);
  const advancesTotal = data.filter((m) => m.kind === 'advance').reduce((s, m) => s + m.amount, 0);

  const groups = useMemo(() => {
    const map = new Map<string, { key: string; name: string; total: number; count: number }>();
    expenses.forEach((m) => {
      const key = m.kind === 'salary' ? SALARIES_KEY : String(m.categoryId);
      const name = m.kind === 'salary' ? t('treasury.kinds.salary') : (m.categoryName ?? '—');
      const g = map.get(key) ?? { key, name, total: 0, count: 0 };
      g.total += m.amount;
      g.count += 1;
      map.set(key, g);
    });
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [expenses, t]);

  const total = groups.reduce((s, g) => s + g.total, 0);
  const max = groups[0]?.total ?? 1;
  const visible = selected
    ? expenses.filter((m) => (selected === SALARIES_KEY ? m.kind === 'salary' : String(m.categoryId) === selected && m.kind === 'expense'))
    : expenses;

  return (
    <>
      <PageHeader
        title={t('nav.expenses')}
        subtitle={t('expenses.subtitle')}
        actions={
          <Button variant="contained" color="error" startIcon={<RemoveCircleOutlineRounded />} onClick={() => setAddOpen(true)}>
            {t('treasury.newExpense')}
          </Button>
        }
      />

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2.5, justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <ToggleButtonGroup size="small" exclusive color="primary" value={period} onChange={(_, v) => { if (v) { setPeriod(v); setSelected(null); } }}>
          <ToggleButton value="month" sx={{ px: 2 }}>{t('statement.thisMonth')}</ToggleButton>
          <ToggleButton value="lastMonth" sx={{ px: 2 }}>{t('expenses.lastMonth')}</ToggleButton>
          <ToggleButton value="year" sx={{ px: 2 }}>{t('statement.thisYear')}</ToggleButton>
        </ToggleButtonGroup>
        <Typography color="text.secondary" variant="body2">{formatDate(from)} — {formatDate(to)}</Typography>
      </Stack>

      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1.6fr' }, alignItems: 'start' }}>
          <Card>
            <CardHeader
              title={t('expenses.byCategory')}
              subheader={isLoading ? undefined : t('expenses.total', { amount: formatMoney(total) })}
              slotProps={{ title: { variant: 'h6' }, subheader: { sx: { fontWeight: 700, color: 'error.main' } } }}
            />
            <CardContent sx={{ pt: 0 }}>
              {isLoading && <Skeleton variant="rounded" height={240} />}
              {!isLoading && groups.length === 0 && <Typography color="text.secondary">{t('expenses.empty')}</Typography>}
              <Stack spacing={0.5}>
                {groups.map((g) => {
                  const pct = total ? Math.round((g.total / total) * 100) : 0;
                  const isSel = selected === g.key;
                  return (
                    <Box
                      key={g.key}
                      component="button"
                      type="button"
                      onClick={() => setSelected(isSel ? null : g.key)}
                      aria-pressed={isSel}
                      sx={{
                        all: 'unset',
                        cursor: 'pointer',
                        p: 1.25,
                        borderRadius: 2,
                        bgcolor: isSel ? 'action.selected' : 'transparent',
                        '&:hover': { bgcolor: 'action.hover' },
                        '&:focus-visible': { outline: 2, outlineColor: 'primary.main' },
                      }}
                    >
                      <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.75 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>{g.name}</Typography>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {formatMoney(g.total)} <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>({pct}%)</Box>
                        </Typography>
                      </Stack>
                      <LinearProgress
                        variant="determinate"
                        value={(g.total / max) * 100}
                        color={g.key === SALARIES_KEY ? 'secondary' : 'error'}
                        aria-label={g.name}
                        sx={{ height: 8, borderRadius: 4 }}
                      />
                    </Box>
                  );
                })}
              </Stack>
              {advancesTotal > 0 && (
                <Alert severity="info" sx={{ mt: 2 }}>{t('expenses.advancesNote', { amount: formatMoney(advancesTotal) })}</Alert>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title={selected ? groups.find((g) => g.key === selected)?.name : t('expenses.allExpenses')}
              action={selected && <Chip label={t('expenses.clearFilter')} onDelete={() => setSelected(null)} onClick={() => setSelected(null)} />}
              slotProps={{ title: { variant: 'h6' } }}
            />
            <TableContainer>
              <Table size="small" sx={{ minWidth: 560 }}>
                <TableHead>
                  <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default' } }}>
                    <TableCell>{t('statement.date')}</TableCell>
                    <TableCell>{t('statement.description')}</TableCell>
                    <TableCell>{t('treasury.account')}</TableCell>
                    <TableCell align="left">{t('payment.amount')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {isLoading && <TableRow><TableCell colSpan={4}><Skeleton /></TableCell></TableRow>}
                  {!isLoading && visible.length === 0 && (
                    <TableRow><TableCell colSpan={4} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t('expenses.empty')}</TableCell></TableRow>
                  )}
                  {visible.map((m) => (
                    <TableRow key={m.id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(m.date)}</TableCell>
                      <TableCell>
                        <Typography variant="body2">{m.description}</Typography>
                        {!selected && <Typography variant="caption" color="text.secondary">{m.categoryName ?? t('treasury.kinds.salary')}</Typography>}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{m.accountName}</TableCell>
                      <TableCell align="left" sx={{ whiteSpace: 'nowrap', fontWeight: 700, color: 'error.main' }}>{formatMoney(m.amount)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {addOpen && <CashEntryDialog open onClose={() => setAddOpen(false)} type="expense" accounts={accounts} defaultAccountId={1} />}
    </>
  );
}
