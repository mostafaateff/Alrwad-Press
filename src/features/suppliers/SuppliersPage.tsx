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
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { arSD } from '@mui/x-data-grid/locales';
import AddBusinessRounded from '@mui/icons-material/AddBusinessRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { ErrorState } from '../../components/States';
import { useGetSuppliersQuery } from '../../services/suppliersApi';
import type { Supplier } from '../../types/suppliers';
import { formatMoney, formatNumber, formatRelative } from '../../utils/format';
import { SupplierFormDialog } from './SupplierDialogs';
import { SupplierBalanceText } from './shared';

const normalize = (v: string) => v.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

export default function SuppliersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data = [], isLoading, isError, refetch } = useGetSuppliersQuery();
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const stats = useMemo(
    () => ({
      count: data.filter((s) => s.isActive).length,
      weOwe: data.reduce((sum, s) => sum + Math.max(s.balance, 0), 0),
    }),
    [data],
  );

  const rows = useMemo(() => {
    const q = normalize(search);
    return data.filter((s) => (showInactive || s.isActive) && (!q || normalize(s.name).includes(q) || s.phone.includes(q)));
  }, [data, search, showInactive]);

  const columns: GridColDef<Supplier>[] = [
    {
      field: 'name',
      headerName: t('suppliers.name'),
      flex: 1.6,
      minWidth: 220,
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{row.name}</Typography>
            {!row.isActive && <Chip size="small" color="error" variant="outlined" label={t('customers.inactive')} />}
          </Stack>
          {row.address && <Typography variant="caption" color="text.secondary" noWrap>{row.address}</Typography>}
        </Stack>
      ),
    },
    { field: 'phone', headerName: t('suppliers.phone'), flex: 1, minWidth: 130, renderCell: ({ value }) => <span dir="ltr">{value}</span> },
    { field: 'purchasesCount', headerName: t('suppliers.purchasesCount'), width: 120, type: 'number', align: 'center', headerAlign: 'center' },
    { field: 'lastActivityAt', headerName: t('customers.lastActivity'), flex: 0.9, minWidth: 120, valueFormatter: (v: string | null) => formatRelative(v) },
    {
      field: 'balance',
      headerName: t('customers.balance'),
      flex: 1.1,
      minWidth: 160,
      type: 'number',
      align: 'left',
      headerAlign: 'left',
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <SupplierBalanceText value={row.balance} />
        </Stack>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('nav.suppliers')}
        subtitle={t('suppliers.subtitle')}
        actions={
          <>
            <Button variant="outlined" startIcon={<ReceiptLongRounded />} onClick={() => navigate('/purchases/new')}>
              {t('suppliers.newPurchase')}
            </Button>
            <Button variant="contained" startIcon={<AddBusinessRounded />} onClick={() => setFormOpen(true)}>
              {t('suppliers.add')}
            </Button>
          </>
        }
      />

      <Box sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' } }}>
        <StatCard loading={isLoading} label={t('suppliers.count')} value={formatNumber(stats.count)} icon={<LocalShippingRounded />} />
        <StatCard loading={isLoading} label={t('suppliers.totalWeOwe')} value={formatMoney(stats.weOwe)} icon={<AccountBalanceRounded />} tone="error" />
      </Box>

      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <Card>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ p: 2, justifyContent: 'space-between', alignItems: { md: 'center' } }}>
            <TextField
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('suppliers.searchPlaceholder')}
              sx={{ width: { xs: '100%', md: 340 } }}
              slotProps={{
                htmlInput: { 'aria-label': t('common.search') },
                input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> },
              }}
            />
            <FormControlLabel
              control={<Checkbox size="small" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />}
              label={t('customers.showInactive')}
              slotProps={{ typography: { variant: 'body2' } }}
            />
          </Stack>
          <DataGrid
            rows={rows}
            columns={columns}
            loading={isLoading}
            rowHeight={60}
            disableRowSelectionOnClick
            disableColumnMenu
            onRowClick={({ row }) => navigate(`/suppliers/${row.id}`)}
            getRowClassName={({ row }) => (row.isActive ? '' : 'row-inactive')}
            localeText={{
              ...arSD.components.MuiDataGrid.defaultProps.localeText,
              paginationDisplayedRows: ({ from, to, count }) => `${formatNumber(from)}–${formatNumber(to)} من ${formatNumber(count)}`,
            }}
            pageSizeOptions={[10, 25, 50]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } }, sorting: { sortModel: [{ field: 'balance', sort: 'desc' }] } }}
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

      <SupplierFormDialog open={formOpen} onClose={() => setFormOpen(false)} onSaved={(s) => navigate(`/suppliers/${s.id}`)} />
    </>
  );
}
