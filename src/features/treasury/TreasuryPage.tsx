import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  IconButton,
  InputAdornment,
  MenuItem,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { arSD } from '@mui/x-data-grid/locales';
import RemoveCircleOutlineRounded from '@mui/icons-material/RemoveCircleOutlineRounded';
import AddCircleOutlineRounded from '@mui/icons-material/AddCircleOutlineRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import BadgeRounded from '@mui/icons-material/BadgeRounded';
import HandshakeRounded from '@mui/icons-material/HandshakeRounded';
import LockClockRounded from '@mui/icons-material/LockClockRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import RestoreRounded from '@mui/icons-material/RestoreRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { ErrorState } from '../../components/States';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import {
  useGetCashCategoriesQuery,
  useGetCashMovementsQuery,
  useGetClosingsQuery,
  useGetTreasuryAccountsQuery,
  useRemoveCashCategoryMutation,
  useSaveCashCategoryMutation,
  useSetAccountActiveMutation,
} from '../../services/treasuryApi';
import type { CashCategoryType, CashMovement, CashMovementKind, DailyClosing, TreasuryAccount } from '../../types/treasury';
import { brand } from '../../theme/brand';
import { formatDate, formatMoney, formatNumber } from '../../utils/format';
import {
  AccountDialog,
  CashEntryDialog,
  ClosingDialog,
  ResolveClosingDialog,
  TransferDialog,
} from './TreasuryDialogs';
import { AdvanceDialog, PayslipDialog } from '../employees/EmployeeDialogs';
import { KIND_COLOR } from './treasuryFormat';

type Period = 'today' | 'week' | 'month' | 'all';
const periodFrom = (p: Period) =>
  p === 'today'
    ? dayjs().format('YYYY-MM-DD')
    : p === 'week'
      ? dayjs().subtract(6, 'day').format('YYYY-MM-DD')
      : p === 'month'
        ? dayjs().startOf('month').format('YYYY-MM-DD')
        : null;


type DialogState =
  | { kind: 'entry'; type: CashCategoryType }
  | { kind: 'transfer' }
  | { kind: 'payslip' }
  | { kind: 'advance' }
  | { kind: 'closing' }
  | { kind: 'account'; account: TreasuryAccount | null }
  | null;

// ---------------------------------------------------------------------------- account cards

function AccountCard({ account, selected, onSelect }: { account: TreasuryAccount; selected: boolean; onSelect: () => void }) {
  const { t } = useTranslation();
  return (
    <Card
      sx={(theme) => ({
        borderColor: selected ? 'secondary.main' : 'divider',
        borderWidth: selected ? 2 : 1,
        bgcolor: selected ? alpha(theme.palette.secondary.main, 0.04) : 'background.paper',
        opacity: account.isActive ? 1 : 0.55,
      })}
    >
      <CardActionArea onClick={onSelect} aria-pressed={selected}>
        <CardContent sx={{ p: 2 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{account.name}</Typography>
            <Chip size="small" variant="outlined" label={t(`treasury.accountTypes.${account.type}`)} />
          </Stack>
          <Typography variant="h5" sx={{ my: 1, color: account.balance < 0 ? 'error.main' : 'text.primary' }}>{formatMoney(account.balance)}</Typography>
          <Stack direction="row" spacing={1.5}>
            <Typography variant="caption" color="success.main" sx={{ fontWeight: 700 }}>+{formatMoney(account.todayIn, false)}</Typography>
            <Typography variant="caption" color="error.main" sx={{ fontWeight: 700 }}>−{formatMoney(account.todayOut, false)}</Typography>
            <Typography variant="caption" color="text.secondary">{t('treasury.today')}</Typography>
          </Stack>
          <Typography variant="caption" color={account.pendingDifferences ? 'warning.main' : 'text.secondary'} component="p" sx={{ mt: 0.5 }}>
            {account.pendingDifferences
              ? t('treasury.pendingCount', { count: account.pendingDifferences })
              : account.lastClosingDate
                ? t('treasury.lastClosing', { date: formatDate(account.lastClosingDate) })
                : t('treasury.neverClosed')}
          </Typography>
        </CardContent>
      </CardActionArea>
    </Card>
  );
}

// ---------------------------------------------------------------------------- movements tab

function MovementsTab({ accountId, accounts }: { accountId: number | null; accounts: TreasuryAccount[] }) {
  const { t } = useTranslation();
  const [period, setPeriod] = useState<Period>('today');
  const [kind, setKind] = useState<CashMovementKind | 'all'>('all');
  const [search, setSearch] = useState('');
  const { data = [], isLoading, isError, refetch } = useGetCashMovementsQuery({ accountId, from: periodFrom(period), to: null });

  const rows = useMemo(() => {
    const q = search.trim();
    return data.filter(
      (m) =>
        (kind === 'all' || m.kind === kind || (kind === 'transfer_in' && m.kind === 'transfer_out')) &&
        (!q || m.description.includes(q) || m.categoryName?.includes(q) || m.employeeName?.includes(q)),
    );
  }, [data, kind, search]);
  const totalIn = rows.filter((m) => m.direction === 'in' && m.kind !== 'opening').reduce((s, m) => s + m.amount, 0);
  const totalOut = rows.filter((m) => m.direction === 'out').reduce((s, m) => s + m.amount, 0);

  const columns: GridColDef<CashMovement>[] = [
    { field: 'date', headerName: t('statement.date'), width: 110, valueFormatter: (v: string) => formatDate(v) },
    ...(accountId ? [] : [{ field: 'accountName', headerName: t('treasury.account'), width: 140 } as GridColDef<CashMovement>]),
    {
      field: 'kind',
      headerName: t('treasury.type'),
      width: 140,
      renderCell: ({ row }) => <Chip size="small" variant="outlined" color={KIND_COLOR[row.kind]} label={row.categoryName ?? t(`treasury.kinds.${row.kind}`)} />,
    },
    {
      field: 'description',
      headerName: t('statement.description'),
      flex: 1,
      minWidth: 240,
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%', minWidth: 0 }}>
          <Typography variant="body2" noWrap>{row.description}</Typography>
          {row.employeeName && <Typography variant="caption" color="text.secondary">{t('treasury.employee')}: {row.employeeName}</Typography>}
        </Stack>
      ),
    },
    {
      field: 'in',
      headerName: t('treasury.in'),
      width: 120,
      align: 'left',
      headerAlign: 'left',
      valueGetter: (_, row) => (row.direction === 'in' ? row.amount : null),
      renderCell: ({ value }) => (value ? <Typography variant="body2" sx={{ fontWeight: 700, color: 'success.main', lineHeight: '52px' }}>{formatMoney(value, false)}</Typography> : ''),
    },
    {
      field: 'out',
      headerName: t('treasury.out'),
      width: 120,
      align: 'left',
      headerAlign: 'left',
      valueGetter: (_, row) => (row.direction === 'out' ? row.amount : null),
      renderCell: ({ value }) => (value ? <Typography variant="body2" sx={{ fontWeight: 700, color: 'error.main', lineHeight: '52px' }}>{formatMoney(value, false)}</Typography> : ''),
    },
    { field: 'createdBy', headerName: t('inventory.by'), width: 100 },
  ];

  return (
    <>
      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ p: 2, alignItems: { lg: 'center' }, justifyContent: 'space-between' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
          <ToggleButtonGroup size="small" exclusive color="primary" value={period} onChange={(_, v) => v && setPeriod(v)}>
            <ToggleButton value="today" sx={{ px: 1.5 }}>{t('treasury.today')}</ToggleButton>
            <ToggleButton value="week" sx={{ px: 1.5 }}>{t('treasury.last7')}</ToggleButton>
            <ToggleButton value="month" sx={{ px: 1.5 }}>{t('statement.thisMonth')}</ToggleButton>
            <ToggleButton value="all" sx={{ px: 1.5 }}>{t('statement.all')}</ToggleButton>
          </ToggleButtonGroup>
          <TextField select value={kind} onChange={(e) => setKind(e.target.value as CashMovementKind | 'all')} sx={{ minWidth: 170 }} slotProps={{ select: { inputProps: { 'aria-label': t('treasury.type') } } }}>
            <MenuItem value="all">{t('treasury.allTypes')}</MenuItem>
            {(['customer_payment', 'supplier_payment', 'expense', 'income', 'salary', 'advance', 'transfer_in', 'cash_difference'] as const).map((k) => (
              <MenuItem key={k} value={k}>{k === 'transfer_in' ? t('treasury.transfers') : t(`treasury.kinds.${k}`)}</MenuItem>
            ))}
          </TextField>
          <TextField
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('common.search')}
            slotProps={{ htmlInput: { 'aria-label': t('common.search') }, input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
          />
        </Stack>
        <Stack direction="row" spacing={2}>
          <Typography variant="body2">{t('treasury.in')}: <Box component="b" sx={{ color: 'success.main' }}>{formatMoney(totalIn)}</Box></Typography>
          <Typography variant="body2">{t('treasury.out')}: <Box component="b" sx={{ color: 'error.main' }}>{formatMoney(totalOut)}</Box></Typography>
        </Stack>
      </Stack>
      {isError ? (
        <Box sx={{ p: 2 }}><ErrorState onRetry={refetch} /></Box>
      ) : (
        <DataGrid
          rows={rows}
          columns={columns}
          loading={isLoading}
          rowHeight={52}
          disableRowSelectionOnClick
          disableColumnMenu
          getRowClassName={() => ''}
          localeText={{
            ...arSD.components.MuiDataGrid.defaultProps.localeText,
            noRowsLabel: t('treasury.noMovements', { accounts: accounts.length }),
            paginationDisplayedRows: ({ from, to, count }) => `${formatNumber(from)}–${formatNumber(to)} من ${formatNumber(count)}`,
          }}
          pageSizeOptions={[25, 50, 100]}
          initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
          sx={{
            border: 0,
            borderTop: 1,
            borderColor: 'divider',
            borderRadius: 0,
            minHeight: 300,
            '& .MuiDataGrid-columnHeaders': { bgcolor: 'background.default' },
            '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 700, color: 'text.secondary' },
            '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': { outline: 'none' },
          }}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------- closings tab

function ClosingsTab({ onResolve }: { onResolve: (c: DailyClosing) => void }) {
  const { t } = useTranslation();
  const { data, isLoading } = useGetClosingsQuery();
  return (
    <TableContainer>
      <Table size="small" sx={{ minWidth: 820 }}>
        <TableHead>
          <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default', whiteSpace: 'nowrap' } }}>
            <TableCell>{t('statement.date')}</TableCell>
            <TableCell>{t('treasury.account')}</TableCell>
            <TableCell align="left">{t('treasury.expectedBalance')}</TableCell>
            <TableCell align="left">{t('treasury.actualBalance')}</TableCell>
            <TableCell align="left">{t('treasury.difference')}</TableCell>
            <TableCell>{t('inventory.status')}</TableCell>
            <TableCell>{t('customerForm.notes')}</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {isLoading && <TableRow><TableCell colSpan={8}><Skeleton /></TableCell></TableRow>}
          {data?.length === 0 && <TableRow><TableCell colSpan={8} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t('treasury.noClosings')}</TableCell></TableRow>}
          {data?.map((c) => (
            <TableRow key={c.id} hover sx={{ bgcolor: c.status === 'pending' ? (th) => alpha(th.palette.warning.main, 0.06) : undefined }}>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(c.date)}</TableCell>
              <TableCell>{c.accountName}</TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(c.expectedBalance)}</TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>{formatMoney(c.actualBalance)}</TableCell>
              <TableCell align="left" sx={{ whiteSpace: 'nowrap', fontWeight: 800, color: c.difference === 0 ? 'success.main' : 'error.main' }}>
                {c.difference === 0 ? '—' : `${c.difference < 0 ? t('treasury.shortage') : t('treasury.overage')} ${formatMoney(Math.abs(c.difference))}`}
              </TableCell>
              <TableCell>
                <Chip size="small" color={c.status === 'matched' ? 'success' : c.status === 'pending' ? 'warning' : 'default'} label={t(`treasury.closingStatus.${c.status}`)} />
              </TableCell>
              <TableCell sx={{ color: 'text.secondary', maxWidth: 260 }}>
                {c.note ?? '—'}
                {c.resolutionNote && (
                  <Typography variant="caption" component="p">
                    {t(`treasury.resolutionShort.${c.resolution}`)}: {c.resolutionNote}
                  </Typography>
                )}
              </TableCell>
              <TableCell align="left">
                {c.status === 'pending' && <Button size="small" variant="outlined" color="warning" onClick={() => onResolve(c)}>{t('treasury.resolve')}</Button>}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

// ---------------------------------------------------------------------------- settings tab

function CategoryList({ type }: { type: CashCategoryType }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { data = [] } = useGetCashCategoriesQuery();
  const [save, saveState] = useSaveCashCategoryMutation();
  const [remove] = useRemoveCashCategoryMutation();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const add = async () => {
    setError(null);
    try {
      await save({ data: { name, type } }).unwrap();
      setName('');
      dispatch(showToast(t('common.saved')));
    } catch (err) {
      setError(toApiError(err).fieldErrors?.name ?? toApiError(err).message);
    }
  };
  const toggle = async (id: number) => {
    try {
      const r = await remove(id).unwrap();
      dispatch(showToast(t(`inventory.result.${r}`), r === 'deactivated' ? 'info' : 'success'));
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };

  return (
    <Box>
      <Typography variant="subtitle1" sx={{ mb: 1.5 }}>{t(type === 'expense' ? 'treasury.expenseCategories' : 'treasury.incomeCategories')}</Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
        {data.filter((c) => c.type === type).map((c) => (
          <Tooltip
            key={c.id}
            describeChild
            title={c.isSystem ? t('treasury.systemCategory') : !c.isActive ? t('inventory.optionInactiveHint') : c.usageCount ? t('treasury.categoryUsed', { count: c.usageCount }) : t('inventory.optionUnusedHint')}
          >
            <Chip
              label={c.name}
              icon={c.isSystem || (c.usageCount > 0 && c.isActive) ? <LockRounded sx={{ fontSize: 14 }} /> : undefined}
              color={c.isActive ? (type === 'expense' ? 'error' : 'success') : 'default'}
              variant={c.isActive ? 'outlined' : 'filled'}
              sx={{ textDecoration: c.isActive ? 'none' : 'line-through' }}
              onClick={!c.isActive ? () => toggle(c.id) : undefined}
              onDelete={c.isActive && !c.isSystem ? () => toggle(c.id) : undefined}
            />
          </Tooltip>
        ))}
      </Stack>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <TextField
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void add();
            }
          }}
          placeholder={t('treasury.newCategory')}
          slotProps={{ htmlInput: { 'aria-label': t('treasury.newCategory') } }}
          error={Boolean(error)}
          helperText={error ?? undefined}
          sx={{ width: 240 }}
        />
        <Button variant="outlined" startIcon={<AddRounded />} onClick={add} loading={saveState.isLoading} sx={{ mt: 0.25 }}>{t('common.add')}</Button>
      </Stack>
    </Box>
  );
}

function SettingsTab({ accounts, onEditAccount }: { accounts: TreasuryAccount[]; onEditAccount: (a: TreasuryAccount | null) => void }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [setActive] = useSetAccountActiveMutation();
  const toggle = async (a: TreasuryAccount) => {
    try {
      await setActive({ id: a.id, isActive: !a.isActive }).unwrap();
      dispatch(showToast(a.isActive ? t('treasury.accountDeactivated') : t('treasury.accountActivated')));
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };
  return (
    <Box sx={{ p: 2.5, display: 'grid', gap: 4 }}>
      <CategoryList type="expense" />
      <CategoryList type="income" />
      <Box>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
          <Typography variant="subtitle1">{t('treasury.accountsTitle')}</Typography>
          <Button variant="outlined" startIcon={<AddRounded />} onClick={() => onEditAccount(null)}>{t('treasury.addAccount')}</Button>
        </Stack>
        <Table size="small">
          <TableBody>
            {accounts.map((a) => (
              <TableRow key={a.id} sx={{ opacity: a.isActive ? 1 : 0.55 }}>
                <TableCell sx={{ fontWeight: 700 }}>{a.name}</TableCell>
                <TableCell>{t(`treasury.accountTypes.${a.type}`)}</TableCell>
                <TableCell>{formatMoney(a.balance)}</TableCell>
                <TableCell align="left" sx={{ whiteSpace: 'nowrap' }}>
                  <IconButton size="small" onClick={() => onEditAccount(a)} aria-label={t('common.edit')}><EditRounded fontSize="small" /></IconButton>
                  <IconButton size="small" onClick={() => toggle(a)} aria-label={a.isActive ? t('customerDetails.deactivate') : t('customerDetails.activate')}>
                    {a.isActive ? <BlockRounded fontSize="small" /> : <RestoreRounded fontSize="small" />}
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
    </Box>
  );
}

// ---------------------------------------------------------------------------- page

export default function TreasuryPage() {
  const { t } = useTranslation();
  const { data: accounts = [], isLoading, isError, refetch } = useGetTreasuryAccountsQuery();
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<'movements' | 'closings' | 'settings'>('movements');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [resolving, setResolving] = useState<DailyClosing | null>(null);
  const close = () => setDialog(null);

  const active = accounts.filter((a) => a.isActive);
  const total = active.reduce((s, a) => s + a.balance, 0);
  const pending = accounts.reduce((s, a) => s + a.pendingDifferences, 0);

  return (
    <>
      <PageHeader title={t('nav.treasury')} subtitle={t('treasury.subtitle')} />

      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mb: 2.5 }}>
        <Button variant="contained" color="error" startIcon={<RemoveCircleOutlineRounded />} onClick={() => setDialog({ kind: 'entry', type: 'expense' })}>{t('treasury.newExpense')}</Button>
        <Button variant="contained" color="success" startIcon={<AddCircleOutlineRounded />} onClick={() => setDialog({ kind: 'entry', type: 'income' })}>{t('treasury.newIncome')}</Button>
        <Button variant="outlined" startIcon={<SwapHorizRounded />} onClick={() => setDialog({ kind: 'transfer' })}>{t('treasury.transfer')}</Button>
        <Button variant="outlined" startIcon={<BadgeRounded />} onClick={() => setDialog({ kind: 'payslip' })}>{t('treasury.salary')}</Button>
        <Button variant="outlined" color="warning" startIcon={<HandshakeRounded />} onClick={() => setDialog({ kind: 'advance' })}>{t('treasury.advance')}</Button>
        <Button variant="contained" startIcon={<LockClockRounded />} onClick={() => setDialog({ kind: 'closing' })} sx={{ bgcolor: brand.purple[700] }}>{t('treasury.closing')}</Button>
      </Stack>

      {pending > 0 && (
        <Alert severity="warning" sx={{ mb: 2.5 }} action={<Button color="inherit" size="small" onClick={() => setTab('closings')}>{t('treasury.review')}</Button>}>
          {t('treasury.pendingAlert', { count: pending })}
        </Alert>
      )}

      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <Box sx={{ display: 'grid', gap: 2, mb: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: `repeat(${Math.min(active.length + 1, 5)}, 1fr)` } }}>
          {isLoading
            ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} variant="rounded" height={150} />)
            : active.map((a) => <AccountCard key={a.id} account={a} selected={selected === a.id} onSelect={() => setSelected(selected === a.id ? null : a.id)} />)}
          {!isLoading && (
            <Card sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', border: 0 }}>
              <CardContent>
                <Typography variant="body2" sx={{ fontWeight: 700, opacity: 0.85 }}>{t('treasury.totalAll')}</Typography>
                <Typography variant="h5" sx={{ my: 1 }}>{formatMoney(total)}</Typography>
                <Typography variant="caption" sx={{ opacity: 0.8 }}>{t('treasury.accountsCount', { count: active.length })}</Typography>
              </CardContent>
            </Card>
          )}
        </Box>
      )}

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }} indicatorColor="secondary">
          <Tab value="movements" sx={{ fontWeight: 700 }} label={selected ? `${t('treasury.movements')} — ${accounts.find((a) => a.id === selected)?.name}` : t('treasury.movements')} />
          <Tab value="closings" sx={{ fontWeight: 700 }} label={pending ? `${t('treasury.closings')} (${pending})` : t('treasury.closings')} />
          <Tab value="settings" sx={{ fontWeight: 700 }} label={t('treasury.settings')} />
        </Tabs>
        {tab === 'movements' && <MovementsTab accountId={selected} accounts={accounts} />}
        {tab === 'closings' && <ClosingsTab onResolve={setResolving} />}
        {tab === 'settings' && <SettingsTab accounts={accounts} onEditAccount={(a) => setDialog({ kind: 'account', account: a })} />}
      </Card>

      {dialog?.kind === 'entry' && <CashEntryDialog open onClose={close} type={dialog.type} accounts={accounts} defaultAccountId={selected} />}
      {dialog?.kind === 'transfer' && <TransferDialog open onClose={close} accounts={accounts} />}
      {dialog?.kind === 'payslip' && <PayslipDialog open onClose={close} />}
      {dialog?.kind === 'advance' && <AdvanceDialog open onClose={close} />}
      {dialog?.kind === 'closing' && <ClosingDialog open onClose={close} accounts={accounts} defaultAccountId={selected} />}
      {dialog?.kind === 'account' && <AccountDialog open onClose={close} account={dialog.account} />}
      <ResolveClosingDialog closing={resolving} onClose={() => setResolving(null)} />
    </>
  );
}
