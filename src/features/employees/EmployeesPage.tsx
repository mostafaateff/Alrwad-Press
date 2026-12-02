import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, Card, Checkbox, Chip, FormControlLabel, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { arSD } from '@mui/x-data-grid/locales';
import PersonAddAlt1Rounded from '@mui/icons-material/PersonAddAlt1Rounded';
import ReceiptRounded from '@mui/icons-material/ReceiptRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import GroupsRounded from '@mui/icons-material/GroupsRounded';
import HandshakeRounded from '@mui/icons-material/HandshakeRounded';
import VerifiedUserRounded from '@mui/icons-material/VerifiedUserRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { ErrorState } from '../../components/States';
import { useGetEmployeesQuery } from '../../services/employeesApi';
import type { Employee } from '../../types/employees';
import { formatMoney, formatNumber } from '../../utils/format';
import { EmployeeFormDialog, PayslipDialog } from './EmployeeDialogs';

const normalize = (v: string) => v.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

export default function EmployeesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data = [], isLoading, isError, refetch } = useGetEmployeesQuery();
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [payslipOpen, setPayslipOpen] = useState(false);

  const active = data.filter((e) => e.isActive);
  const stats = {
    count: active.length,
    insured: active.filter((e) => e.isInsured).length,
    advances: data.reduce((s, e) => s + e.advancesBalance, 0),
  };

  const rows = useMemo(() => {
    const q = normalize(search);
    return data.filter((e) => (showInactive || e.isActive) && (!q || normalize(e.name).includes(q) || normalize(e.jobTitle).includes(q)));
  }, [data, search, showInactive]);

  const columns: GridColDef<Employee>[] = [
    {
      field: 'name',
      headerName: t('employees.name'),
      flex: 1.4,
      minWidth: 200,
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{row.name}</Typography>
            {!row.isActive && <Chip size="small" color="error" variant="outlined" label={t('employees.ended')} />}
          </Stack>
          <Typography variant="caption" color="text.secondary">{row.jobTitle}</Typography>
        </Stack>
      ),
    },
    {
      field: 'rate',
      headerName: t('employees.pay'),
      flex: 1,
      minWidth: 160,
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>{formatMoney(row.rate)}</Typography>
          <Typography variant="caption" color="text.secondary">{t(`employees.payTypes.${row.payType}`)}</Typography>
        </Stack>
      ),
    },
    { field: 'lastPaidPeriod', headerName: t('employees.lastPaid'), flex: 0.9, minWidth: 140, valueFormatter: (v: string | null) => v ?? '—' },
    {
      field: 'advancesBalance',
      headerName: t('employees.advances'),
      flex: 0.8,
      minWidth: 120,
      renderCell: ({ value }) =>
        value > 0 ? <Typography variant="body2" sx={{ fontWeight: 700, color: 'warning.main', lineHeight: '60px' }}>{formatMoney(value)}</Typography> : '—',
    },
    {
      field: 'isInsured',
      headerName: t('employees.insurance'),
      width: 110,
      renderCell: ({ row }) => (row.isInsured ? <Chip size="small" color="success" variant="outlined" label={t('employees.insured')} /> : <Chip size="small" variant="outlined" label={t('employees.notInsured')} />),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('nav.employees')}
        subtitle={t('employees.subtitle')}
        actions={
          <>
            <Button variant="outlined" color="secondary" startIcon={<ReceiptRounded />} onClick={() => setPayslipOpen(true)}>{t('employees.payslipTitle')}</Button>
            <Button variant="contained" startIcon={<PersonAddAlt1Rounded />} onClick={() => setFormOpen(true)}>{t('employees.add')}</Button>
          </>
        }
      />
      <Box sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
        <StatCard loading={isLoading} label={t('employees.count')} value={formatNumber(stats.count)} icon={<GroupsRounded />} />
        <StatCard loading={isLoading} label={t('employees.insuredCount')} value={formatNumber(stats.insured)} icon={<VerifiedUserRounded />} tone="success" />
        <StatCard loading={isLoading} label={t('employees.advancesTotal')} value={formatMoney(stats.advances)} icon={<HandshakeRounded />} tone="warning" />
      </Box>
      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <Card>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ p: 2, justifyContent: 'space-between', alignItems: { md: 'center' } }}>
            <TextField
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('employees.searchPlaceholder')}
              sx={{ width: { xs: '100%', md: 340 } }}
              slotProps={{ htmlInput: { 'aria-label': t('common.search') }, input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
            />
            <FormControlLabel
              control={<Checkbox size="small" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />}
              label={t('employees.showEnded')}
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
            onRowClick={({ row }) => navigate(`/employees/${row.id}`)}
            localeText={{
              ...arSD.components.MuiDataGrid.defaultProps.localeText,
              paginationDisplayedRows: ({ from, to, count }) => `${formatNumber(from)}–${formatNumber(to)} من ${formatNumber(count)}`,
            }}
            pageSizeOptions={[25, 50]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            sx={{
              border: 0,
              borderTop: 1,
              borderColor: 'divider',
              borderRadius: 0,
              '& .MuiDataGrid-columnHeaders': { bgcolor: 'background.default' },
              '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 700, color: 'text.secondary' },
              '& .MuiDataGrid-row': { cursor: 'pointer' },
              '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': { outline: 'none' },
            }}
          />
        </Card>
      )}
      <EmployeeFormDialog open={formOpen} onClose={() => setFormOpen(false)} onSaved={(e) => navigate(`/employees/${e.id}`)} />
      {payslipOpen && <PayslipDialog open onClose={() => setPayslipOpen(false)} />}
    </>
  );
}
