import { useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Box, Button, Card, InputAdornment, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { arSD } from '@mui/x-data-grid/locales';
import AddRounded from '@mui/icons-material/AddRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import AssignmentRounded from '@mui/icons-material/AssignmentRounded';
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { ErrorState } from '../../components/States';
import { DepartmentChips, OrderStatusChip } from '../../components/OrderChips';
import { useGetOrderListQuery } from '../../services/ordersApi';
import type { Order } from '../../types/orders';
import { formatDate, formatMoney, formatNumber, isOverdue } from '../../utils/format';

type Filter = 'active' | 'ready' | 'delivered' | 'cancelled' | 'all';

const normalize = (v: string) => v.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

const matchFilter = (o: Order, f: Filter) =>
  f === 'all' ||
  (f === 'active' && !['ready', 'delivered', 'cancelled'].includes(o.status)) ||
  (f === 'ready' && o.status === 'ready') ||
  (f === 'delivered' && o.status === 'delivered') ||
  (f === 'cancelled' && o.status === 'cancelled');

export default function OrdersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data = [], isLoading, isError, refetch } = useGetOrderListQuery();
  const [filter, setFilter] = useState<Filter>('active');
  const [search, setSearch] = useState('');

  const stats = useMemo(
    () => ({
      active: data.filter((o) => matchFilter(o, 'active')).length,
      ready: data.filter((o) => o.status === 'ready').length,
      remaining: data.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.remaining, 0),
    }),
    [data],
  );

  const rows = useMemo(() => {
    const q = normalize(search);
    return data.filter(
      (o) =>
        matchFilter(o, filter) &&
        (!q || o.orderNumber.includes(q) || normalize(o.customerName).includes(q) || o.customerPhone.includes(q) || o.lines.some((l) => normalize(l.description).includes(q))),
    );
  }, [data, filter, search]);

  const columns: GridColDef<Order>[] = [
    { field: 'orderNumber', headerName: t('orders.number'), width: 110, renderCell: ({ value }) => <Typography dir="ltr" sx={{ fontWeight: 800, lineHeight: '62px' }}>#{value}</Typography> },
    {
      field: 'customerName',
      headerName: t('orders.customer'),
      flex: 1.3,
      minWidth: 200,
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%', minWidth: 0 }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{row.customerName}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap>{row.lines.map((l) => l.description).join(' · ')}</Typography>
        </Stack>
      ),
    },
    { field: 'departments', headerName: t('orders.departments'), width: 150, sortable: false, renderCell: ({ row }) => <Stack sx={{ justifyContent: 'center', height: '100%' }}><DepartmentChips departments={row.departments} /></Stack> },
    { field: 'status', headerName: t('orders.status'), width: 130, renderCell: ({ row }) => <OrderStatusChip status={row.status} /> },
    {
      field: 'dueDate',
      headerName: t('orders.dueDate'),
      width: 110,
      renderCell: ({ row }) => {
        const late = isOverdue(row.dueDate, row.status);
        return <Typography variant="body2" sx={{ lineHeight: '62px', color: late ? 'error.main' : 'inherit', fontWeight: late ? 800 : 400 }}>{formatDate(row.dueDate)}</Typography>;
      },
    },
    { field: 'total', headerName: t('orders.total'), width: 120, type: 'number', align: 'left', headerAlign: 'left', valueFormatter: (v: number) => formatMoney(v) },
    {
      field: 'remaining',
      headerName: t('orders.remaining'),
      width: 120,
      type: 'number',
      align: 'left',
      headerAlign: 'left',
      renderCell: ({ row }) => (
        <Typography variant="body2" sx={{ lineHeight: '62px', fontWeight: 800, color: row.remaining > 0 ? 'error.main' : 'success.main' }}>
          {row.status === 'cancelled' ? '—' : formatMoney(row.remaining)}
        </Typography>
      ),
    },
  ];

  const tabs: Filter[] = ['active', 'ready', 'delivered', 'cancelled', 'all'];

  return (
    <>
      <PageHeader
        title={t('nav.orders')}
        subtitle={t('ordersPage.subtitle')}
        actions={
          <>
            <Button variant="outlined" startIcon={<SettingsRounded />} component={RouterLink} to="/orders/settings">{t('ordersPage.settings')}</Button>
            <Button variant="contained" color="secondary" startIcon={<AddRounded />} onClick={() => navigate('/orders/new')}>{t('common.newOrder')}</Button>
          </>
        }
      />
      <Box sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
        <StatCard loading={isLoading} label={t('ordersPage.inProgress')} value={formatNumber(stats.active)} icon={<AssignmentRounded />} />
        <StatCard loading={isLoading} label={t('ordersPage.readyCount')} value={formatNumber(stats.ready)} icon={<Inventory2Rounded />} tone="success" />
        <StatCard loading={isLoading} label={t('ordersPage.remainingTotal')} value={formatMoney(stats.remaining)} icon={<AccountBalanceRounded />} tone="error" />
      </Box>
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <Card>
          <Tabs value={filter} onChange={(_, v) => setFilter(v)} variant="scrollable" allowScrollButtonsMobile sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }} indicatorColor="secondary">
            {tabs.map((f) => (
              <Tab key={f} value={f} sx={{ fontWeight: 700 }} label={`${t(`ordersPage.filters.${f}`)} (${formatNumber(data.filter((o) => matchFilter(o, f)).length)})`} />
            ))}
          </Tabs>
          <Box sx={{ p: 2 }}>
            <TextField
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('ordersPage.searchPlaceholder')}
              sx={{ width: { xs: '100%', md: 380 } }}
              slotProps={{ htmlInput: { 'aria-label': t('common.search') }, input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
            />
          </Box>
          <DataGrid
            rows={rows}
            columns={columns}
            loading={isLoading}
            rowHeight={62}
            disableRowSelectionOnClick
            disableColumnMenu
            onRowClick={({ row }) => navigate(`/orders/${row.id}`)}
            localeText={{
              ...arSD.components.MuiDataGrid.defaultProps.localeText,
              noRowsLabel: t('ordersPage.empty'),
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
              '& .MuiDataGrid-row': { cursor: 'pointer' },
              '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': { outline: 'none' },
            }}
          />
        </Card>
      )}
    </>
  );
}
