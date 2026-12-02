import { useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  Chip,
  FormControlLabel,
  InputAdornment,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { arSD } from '@mui/x-data-grid/locales';
import AddRounded from '@mui/icons-material/AddRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { ErrorState } from '../../components/States';
import {
  useGetInventoryCategoriesQuery,
  useGetInventoryItemsQuery,
  useGetUnitsQuery,
} from '../../services/inventoryApi';
import type { InventoryItem } from '../../types/inventory';
import { formatNumber, formatRelative } from '../../utils/format';
import { CreateItemDialog } from './CreateItemDialog';
import { formatBase, formatStock, STOCK_LEVEL_COLOR, stockLevel } from './inventoryFormat';

const normalize = (v: string) => v.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

export default function InventoryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const itemsQuery = useGetInventoryItemsQuery();
  const { data: categories = [] } = useGetInventoryCategoriesQuery();
  const { data: units = [] } = useGetUnitsQuery();
  const items = useMemo(() => itemsQuery.data ?? [], [itemsQuery.data]);

  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');
  const [search, setSearch] = useState('');
  const [onlyShortage, setOnlyShortage] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const stats = useMemo(
    () => ({
      total: items.filter((i) => i.isActive).length,
      low: items.filter((i) => i.isActive && ['low', 'out'].includes(stockLevel(i))).length,
      negative: items.filter((i) => i.stock < 0).length,
    }),
    [items],
  );

  const rows = useMemo(() => {
    const q = normalize(search);
    return items.filter((i) => {
      if (categoryFilter !== 'all' && i.categoryId !== categoryFilter) return false;
      if (onlyShortage && stockLevel(i) === 'ok') return false;
      return !q || normalize(i.name).includes(q) || normalize(i.categoryName).includes(q);
    });
  }, [items, categoryFilter, onlyShortage, search]);

  const columns: GridColDef<InventoryItem>[] = [
    {
      field: 'name',
      headerName: t('inventory.item'),
      flex: 2,
      minWidth: 240,
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
            {row.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.categoryName}
            {row.trackingMode === 'roll' && ` · ${t('inventory.openRolls', { count: row.openRolls })}`}
          </Typography>
        </Stack>
      ),
    },
    {
      field: 'stock',
      headerName: t('inventory.stock'),
      flex: 1.4,
      minWidth: 190,
      type: 'number',
      align: 'left',
      headerAlign: 'left',
      renderCell: ({ row }) => (
        <Stack sx={{ justifyContent: 'center', height: '100%' }}>
          <Typography variant="body2" sx={{ fontWeight: 700, color: row.stock < 0 ? 'error.main' : 'text.primary' }}>
            {formatStock(row)}
          </Typography>
          {row.conversions.length > 0 && Math.abs(row.stock) >= Math.min(...row.conversions.map((c) => c.factor)) && (
            <Typography variant="caption" color="text.secondary">
              {formatBase(row)}
            </Typography>
          )}
        </Stack>
      ),
    },
    {
      field: 'minStock',
      headerName: t('inventory.minStockShort'),
      flex: 0.8,
      minWidth: 110,
      valueFormatter: (value: number | null, row) => (value === null ? '—' : formatBase(row, value)),
    },
    {
      field: 'level',
      headerName: t('inventory.status'),
      width: 130,
      sortable: false,
      valueGetter: (_, row) => stockLevel(row),
      renderCell: ({ row }) => {
        const level = stockLevel(row);
        return <Chip size="small" color={STOCK_LEVEL_COLOR[level]} variant={level === 'ok' ? 'outlined' : 'filled'} label={t(`inventory.level.${level}`)} />;
      },
    },
    {
      field: 'lastMovementAt',
      headerName: t('inventory.lastMovement'),
      flex: 0.9,
      minWidth: 120,
      valueFormatter: (value: string | null) => formatRelative(value),
    },
  ];

  return (
    <>
      <PageHeader
        title={t('nav.inventory')}
        subtitle={t('inventory.subtitle')}
        actions={
          <>
            <Button variant="outlined" startIcon={<SettingsRounded />} component={RouterLink} to="/inventory/settings">
              {t('inventory.settingsTitle')}
            </Button>
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => setCreateOpen(true)}>
              {t('inventory.addItem')}
            </Button>
          </>
        }
      />

      <Box sx={{ display: 'grid', gap: 2.5, mb: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
        <StatCard loading={itemsQuery.isLoading} label={t('inventory.itemsTotal')} value={formatNumber(stats.total)} icon={<Inventory2Rounded />} />
        <StatCard loading={itemsQuery.isLoading} label={t('inventory.belowMin')} value={formatNumber(stats.low)} icon={<WarningAmberRounded />} tone="warning" />
        <StatCard loading={itemsQuery.isLoading} label={t('inventory.negativeItems')} value={formatNumber(stats.negative)} icon={<ErrorOutlineRounded />} tone="error" />
      </Box>

      {itemsQuery.isError ? (
        <ErrorState onRetry={itemsQuery.refetch} />
      ) : (
        <Card>
          <Tabs
            value={categoryFilter}
            onChange={(_, v) => setCategoryFilter(v)}
            variant="scrollable"
            allowScrollButtonsMobile
            sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
            indicatorColor="secondary"
          >
            <Tab value="all" label={`${t('customers.filterAll')} (${formatNumber(items.length)})`} sx={{ fontWeight: 700 }} />
            {categories.map((c) => (
              <Tab key={c.id} value={c.id} label={`${c.name} (${formatNumber(c.itemsCount)})`} sx={{ fontWeight: 700 }} />
            ))}
          </Tabs>

          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ p: 2, justifyContent: 'space-between', alignItems: { md: 'center' } }}>
            <TextField
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('inventory.searchPlaceholder')}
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
            <FormControlLabel
              control={<Switch checked={onlyShortage} onChange={(e) => setOnlyShortage(e.target.checked)} color="warning" />}
              label={t('inventory.onlyShortage')}
            />
          </Stack>

          <DataGrid
            rows={rows}
            columns={columns}
            loading={itemsQuery.isLoading}
            rowHeight={62}
            disableRowSelectionOnClick
            disableColumnMenu
            onRowClick={({ row }) => navigate(`/inventory/items/${row.id}`)}
            getRowClassName={({ row }) => (row.isActive ? '' : 'row-inactive')}
            localeText={{
              ...arSD.components.MuiDataGrid.defaultProps.localeText,
              noRowsLabel: t('inventory.noItems'),
              paginationDisplayedRows: ({ from, to, count }) => `${formatNumber(from)}–${formatNumber(to)} من ${formatNumber(count)}`,
            }}
            pageSizeOptions={[10, 25, 50]}
            initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
            sx={{
              border: 0,
              borderRadius: 0,
              '& .MuiDataGrid-columnHeaders': { bgcolor: 'background.default' },
              '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 700, color: 'text.secondary' },
              '& .MuiDataGrid-row': { cursor: 'pointer' },
              '& .row-inactive': { opacity: 0.55 },
              '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': { outline: 'none' },
            }}
          />
        </Card>
      )}

      <CreateItemDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        categories={categories}
        units={units}
        initialCategoryId={categoryFilter === 'all' ? null : categoryFilter}
        onCreated={(item) => navigate(`/inventory/items/${item.id}`)}
      />
    </>
  );
}
