import { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import PrintRounded from '@mui/icons-material/PrintRounded';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { ErrorState } from '../../components/States';
import { useGetCustomerStatementQuery } from '../../services/api';
import type { Customer, LedgerEntryType } from '../../types/domain';
import { formatDate, formatMoney } from '../../utils/format';

type Preset = 'month' | 'quarter' | 'year' | 'all' | 'custom';

const presetRange = (preset: Preset): { from: string; to: string } => {
  const today = dayjs();
  const to = today.format('YYYY-MM-DD');
  switch (preset) {
    case 'month':
      return { from: today.startOf('month').format('YYYY-MM-DD'), to };
    case 'quarter':
      return { from: today.subtract(3, 'month').format('YYYY-MM-DD'), to };
    case 'year':
      return { from: today.startOf('year').format('YYYY-MM-DD'), to };
    default:
      return { from: '', to: '' };
  }
};

const TYPE_COLORS: Record<LedgerEntryType, 'default' | 'primary' | 'secondary' | 'success' | 'warning'> = {
  opening: 'default',
  order: 'primary',
  payment: 'success',
  adjustment: 'warning',
  reversal: 'secondary',
};

/** Signed balance shown as "عليه / له" so the accountant never has to read a minus sign. */
function SignedBalance({ value }: { value: number }) {
  const { t } = useTranslation();
  if (value === 0) return <>0</>;
  return (
    <Box component="span" sx={{ color: value > 0 ? 'error.main' : 'info.main', fontWeight: 700, whiteSpace: 'nowrap' }}>
      {formatMoney(Math.abs(value), false)} {value > 0 ? t('customers.owes') : t('customers.credit')}
    </Box>
  );
}

export function CustomerStatement({ customer }: { customer: Customer }) {
  const { t } = useTranslation();
  const [preset, setPreset] = useState<Preset>('all');
  const [range, setRange] = useState(presetRange('all'));

  const invalidRange = Boolean(range.from && range.to && range.from > range.to);
  const { data, isFetching, isError, refetch } = useGetCustomerStatementQuery(
    { customerId: customer.id, from: range.from || null, to: range.to || null },
    { skip: invalidRange },
  );

  const applyPreset = (p: Preset | null) => {
    if (!p) return;
    setPreset(p);
    if (p !== 'custom') setRange(presetRange(p));
  };

  const periodLabel =
    range.from || range.to
      ? `${t('statement.from')} ${formatDate(range.from || null)} ${t('statement.to')} ${formatDate(range.to || null)}`
      : t('statement.allPeriods');

  return (
    <Box>
      {/* Filters (screen only) */}
      <Stack
        className="no-print"
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        sx={{ p: 2, alignItems: { md: 'center' }, justifyContent: 'space-between' }}
      >
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
          <ToggleButtonGroup size="small" exclusive color="primary" value={preset} onChange={(_, v) => applyPreset(v)}>
            <ToggleButton value="month" sx={{ px: 1.5 }}>{t('statement.thisMonth')}</ToggleButton>
            <ToggleButton value="quarter" sx={{ px: 1.5 }}>{t('statement.last3Months')}</ToggleButton>
            <ToggleButton value="year" sx={{ px: 1.5 }}>{t('statement.thisYear')}</ToggleButton>
            <ToggleButton value="all" sx={{ px: 1.5 }}>{t('statement.all')}</ToggleButton>
          </ToggleButtonGroup>
          <Stack direction="row" spacing={1}>
            <TextField
              type="date"
              label={t('statement.from')}
              value={range.from}
              onChange={(e) => {
                setPreset('custom');
                setRange((r) => ({ ...r, from: e.target.value }));
              }}
              error={invalidRange}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 160 }}
            />
            <TextField
              type="date"
              label={t('statement.to')}
              value={range.to}
              onChange={(e) => {
                setPreset('custom');
                setRange((r) => ({ ...r, to: e.target.value }));
              }}
              error={invalidRange}
              helperText={invalidRange ? t('statement.invalidRange') : undefined}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 160 }}
            />
          </Stack>
        </Stack>
        <Button variant="outlined" startIcon={<PrintRounded />} onClick={() => window.print()} disabled={!data || isFetching}>
          {t('statement.print')}
        </Button>
      </Stack>

      {/* Print header (paper only) */}
      <Box className="print-only" sx={{ mb: 2 }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 1 }}>
          <img src="/logo.png" alt="" width={56} height={56} style={{ borderRadius: '50%' }} />
          <Box>
            <Typography variant="h6">{t('app.name')}</Typography>
            <Typography variant="body2">{t('statement.title')}</Typography>
          </Box>
        </Stack>
        <Typography variant="body2">
          {t('orders.customer')}: <b>{customer.name}</b> — <span dir="ltr">{customer.phone}</span>
        </Typography>
        <Typography variant="body2">{periodLabel}</Typography>
        <Typography variant="caption">
          {t('statement.printedAt')} {dayjs().format('DD/MM/YYYY hh:mm A')}
        </Typography>
      </Box>

      {isError ? (
        <Box sx={{ p: 2 }}>
          <ErrorState onRetry={refetch} />
        </Box>
      ) : (
        <TableContainer>
          <Table size="small" sx={{ minWidth: 720, '& td, & th': { py: 1.25 } }}>
            <TableHead>
              <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default', whiteSpace: 'nowrap' } }}>
                <TableCell>{t('statement.date')}</TableCell>
                <TableCell>{t('statement.description')}</TableCell>
                <TableCell>{t('statement.reference')}</TableCell>
                <TableCell align="left">{t('statement.debit')}</TableCell>
                <TableCell align="left">{t('statement.credit')}</TableCell>
                <TableCell align="left">{t('statement.balance')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {!data ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={6}><Skeleton /></TableCell>
                  </TableRow>
                ))
              ) : (
                <>
                  {range.from && (
                    <TableRow sx={{ bgcolor: 'action.hover' }}>
                      <TableCell>{formatDate(range.from)}</TableCell>
                      <TableCell colSpan={4} sx={{ fontWeight: 700 }}>{t('statement.broughtForward')}</TableCell>
                      <TableCell align="left"><SignedBalance value={data.openingBalance} /></TableCell>
                    </TableRow>
                  )}
                  {data.entries.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>
                        {t('statement.empty')}
                      </TableCell>
                    </TableRow>
                  )}
                  {data.entries.map((e) => (
                    <TableRow key={e.id} hover sx={{ opacity: isFetching ? 0.5 : 1 }}>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(e.date)}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Chip
                            size="small"
                            variant="outlined"
                            color={TYPE_COLORS[e.type]}
                            label={t(`ledgerType.${e.type}`)}
                            className="no-print"
                          />
                          <Typography variant="body2">{e.description}</Typography>
                        </Stack>
                      </TableCell>
                      <TableCell dir="ltr" sx={{ textAlign: 'right', color: 'text.secondary' }}>{e.reference ?? '—'}</TableCell>
                      <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{e.debit ? formatMoney(e.debit, false) : ''}</TableCell>
                      <TableCell align="left" sx={{ whiteSpace: 'nowrap', color: 'success.main' }}>
                        {e.credit ? formatMoney(e.credit, false) : ''}
                      </TableCell>
                      <TableCell align="left"><SignedBalance value={e.balanceAfter} /></TableCell>
                    </TableRow>
                  ))}
                </>
              )}
            </TableBody>
            {data && (
              <TableFooter>
                <TableRow sx={{ '& td': { fontWeight: 800, fontSize: 14, color: 'text.primary', bgcolor: 'background.default', borderTop: 2, borderColor: 'divider' } }}>
                  <TableCell colSpan={3}>{t('statement.totals')}</TableCell>
                  <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(data.totalDebit, false)}</TableCell>
                  <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(data.totalCredit, false)}</TableCell>
                  <TableCell align="left"><SignedBalance value={data.closingBalance} /></TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}
