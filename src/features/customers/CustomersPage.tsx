import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  FormControlLabel,
  InputAdornment,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { arSD } from '@mui/x-data-grid/locales';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import ErrorRounded from '@mui/icons-material/ErrorRounded';
import { CustomerFormDialog } from './CustomerFormDialog';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { BalanceText } from '../../components/BalanceText';
import { ErrorState } from '../../components/States';
import { useGetCustomersQuery } from '../../services/api';
import type { Customer } from '../../types/domain';
import { formatMoney, formatNumber, formatRelative } from '../../utils/format';

type BalanceFilter = 'all' | 'debtors' | 'settled';

/** Strip Arabic letter variants so "احمد" matches "أحمد" and "مصطفي" matches "مصطفى". */
const normalizeArabic = (value: string) =>
  value
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();

export default function CustomersPage() {
  const { t } = useTranslation();
  const { data = [], isLoading, isError, refetch } = useGetCustomersQuery();
  const [search, setSearch] = useState('');
  const [balanceFilter, setBalanceFilter] = useState<BalanceFilter>('all');
  const [showInactive, setShowInactive] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const navigate = useNavigate();

  const stats = useMemo(() => {
    const debtors = data.filter((c) => c.balance > 0);
    return {
      total: data.filter((c) => c.isActive).length,
      debtorsCount: debtors.length,
      totalDebt: debtors.reduce((sum, c) => sum + c.balance, 0),
    };
  }, [data]);

  // Client-side filtering is fine for a few hundred customers.
  // Once the API exists we move this to server-side search + pagination.
  const rows = useMemo(() => {
    const q = normalizeArabic(search);
    return data.filter((c) => {
      if (!showInactive && !c.isActive) return false;
      if (balanceFilter === 'debtors' && c.balance <= 0) return false;
      if (balanceFilter === 'settled' && c.balance > 0) return false;
      if (!q) return true;
      return normalizeArabic(c.name).includes(q) || c.phone.includes(q);
    });
  }, [data, search, balanceFilter, showInactive]);

  const columns: GridColDef<Customer>[] = [
    {
      field: 'name',
      headerName: t('customers.name'),
      flex: 1.6,
      minWidth: 200,
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
              {row.name}
            </Typography>
            {!row.isActive && <Chip size="small" color="error" variant="outlined" label={t('customers.inactive')} />}
          </Stack>
          {row.taxNumber && (
            <Typography variant="caption" color="text.secondary">
              س.ض: {row.taxNumber}
            </Typography>
          )}
        </Stack>
      ),
    },
    {
      field: 'phone',
      headerName: t('customers.phone'),
      flex: 1,
      minWidth: 130,
      renderCell: ({ value }) => <span dir="ltr">{value}</span>,
    },
    {
      field: 'type',
      headerName: t('customers.type'),
      width: 100,
      renderCell: ({ row }) => (
        <Chip
          size="small"
          label={t(`customerType.${row.type}`)}
          color={row.type === 'company' ? 'primary' : 'default'}
          variant="outlined"
        />
      ),
    },
    {
      field: 'ordersCount',
      headerName: t('customers.ordersCount'),
      width: 120,
      type: 'number',
      align: 'center',
      headerAlign: 'center',
    },
    {
      field: 'lastActivityAt',
      headerName: t('customers.lastActivity'),
      flex: 0.9,
      minWidth: 120,
      valueFormatter: (value: string | null) => formatRelative(value),
    },
    {
      field: 'balance',
      headerName: t('customers.balance'),
      flex: 1,
      minWidth: 140,
      type: 'number',
      align: 'left',
      headerAlign: 'left',
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <BalanceText value={row.balance} showLabel />
            {row.creditLimit !== null && row.balance > row.creditLimit && (
              <Tooltip title={t('customers.overLimit', { limit: formatMoney(row.creditLimit) })}>
                <ErrorRounded color="error" fontSize="small" aria-label={t('customers.overLimitShort')} />
              </Tooltip>
            )}
          </Stack>
        </Stack>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('customers.title')}
        subtitle={t('customers.subtitle')}
        actions={
          <Button variant="contained" startIcon={<PersonAddAlt1Rounded />} onClick={() => setFormOpen(true)}>
            {t('customers.add')}
          </Button>
        }
      />

      <Box sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
        <StatCard loading={isLoading} label={t('customers.totalCustomers')} value={formatNumber(stats.total)} icon={<GroupsRounded />} />
        <StatCard
          loading={isLoading}
          label={t('customers.debtorsCount')}
          value={formatNumber(stats.debtorsCount)}
          icon={<WarningAmberRounded />}
          tone="warning"
        />
        <StatCard
          loading={isLoading}
          label={t('customers.totalDebt')}
          value={formatMoney(stats.totalDebt)}
          icon={<AccountBalanceRounded />}
          tone="error"
        />
      </Box>

      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <Card>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            sx={{ p: 2, justifyContent: 'space-between', alignItems: { md: 'center' } }}
          >
            <TextField
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('customers.searchPlaceholder')}
              sx={{ width: { xs: '100%', md: 340 } }}
              slotProps={{
                htmlInput: { 'aria-label': t('common.search') },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchRounded fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
            <FormControlLabel
              control={<Checkbox size="small" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />}
              label={t('customers.showInactive')}
              slotProps={{ typography: { variant: 'body2' } }}
            />
            <ToggleButtonGroup
              size="small"
              exclusive
              color="primary"
              value={balanceFilter}
              onChange={(_, v: BalanceFilter | null) => v && setBalanceFilter(v)}
            >
              <ToggleButton value="all" sx={{ px: 2 }}>{t('customers.filterAll')}</ToggleButton>
              <ToggleButton value="debtors" sx={{ px: 2 }}>{t('customers.filterDebtors')}</ToggleButton>
              <ToggleButton value="settled" sx={{ px: 2 }}>{t('customers.filterSettled')}</ToggleButton>
            </ToggleButtonGroup>
            </Stack>
          </Stack>

          <DataGrid
            rows={rows}
            columns={columns}
            loading={isLoading}
            rowHeight={60}
            disableRowSelectionOnClick
            onRowClick={({ row }) => navigate(`/customers/${row.id}`)}
            getRowClassName={({ row }) => (row.isActive ? '' : 'row-inactive')}
            disableColumnMenu
            localeText={{
              ...arSD.components.MuiDataGrid.defaultProps.localeText,
              // Keep Western digits consistent with the rest of the UI.
              paginationDisplayedRows: ({ from, to, count }) =>
                `${formatNumber(from)}–${formatNumber(to)} من ${formatNumber(count)}`,
            }}
            pageSizeOptions={[10, 25, 50]}
            initialState={{
              pagination: { paginationModel: { pageSize: 10 } },
              sorting: { sortModel: [{ field: 'balance', sort: 'desc' }] },
            }}
            sx={{
              border: 0,
              borderTop: 1,
              borderColor: 'divider',
              borderRadius: 0,
              '& .MuiDataGrid-columnHeaders': { bgcolor: 'background.default' },
              '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 700, color: 'text.secondary' },
              '& .MuiDataGrid-row': { cursor: 'pointer' },
              '& .row-inactive': { opacity: 0.6 },
              '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': { outline: 'none' },
            }}
          />
        </Card>
      )}
      <CustomerFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={(c) => navigate(`/customers/${c.id}`)}
      />
    </>
  );
}
