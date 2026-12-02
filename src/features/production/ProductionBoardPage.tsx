import { useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Chip,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import AddRounded from '@mui/icons-material/AddRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import UndoRounded from '@mui/icons-material/UndoRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import TaskAltRounded from '@mui/icons-material/TaskAltRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { ErrorState } from '../../components/States';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import { useGetProductionOrdersQuery, useSetProductionStatusMutation } from '../../services/productionApi';
import type { ProductionOrder, ProductionStatus, ProductionType } from '../../types/production';
import { formatDate, formatNumber } from '../../utils/format';
import { CompleteDialog } from './ProductionDialogs';
import { nextStatus, prevStatus, specsSummary, STATUS_COLOR, TYPE_COLOR } from './productionFormat';

const COLUMNS: ProductionStatus[] = ['new', 'printing', 'finishing', 'done'];
const DONE_LIMIT = 15;

const normalize = (v: string) => v.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();

function OrderCard({ order, onComplete }: { order: ProductionOrder; onComplete: (o: ProductionOrder) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [setStatus, { isLoading }] = useSetProductionStatusMutation();
  const next = nextStatus(order.status);
  const prev = prevStatus(order.status);

  const move = async (status: ProductionStatus) => {
    try {
      await setStatus({ id: order.id, status }).unwrap();
    } catch (err) {
      dispatch(showToast(toApiError(err).message, 'error'));
    }
  };

  return (
    <Card sx={{ borderInlineStart: 4, borderInlineStartColor: TYPE_COLOR[order.type], opacity: order.status === 'cancelled' ? 0.6 : 1 }}>
      <CardActionArea onClick={() => navigate(`/production-orders/${order.id}`)}>
        <CardContent sx={{ p: 1.75, '&:last-child': { pb: 1.75 } }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
            <Typography variant="body2" dir="ltr" sx={{ fontWeight: 800, color: 'text.secondary' }}>#{order.number}</Typography>
            <Chip size="small" label={t(`production.types.${order.type}`)} sx={{ height: 20, fontSize: 11, bgcolor: alpha(TYPE_COLOR[order.type], 0.1), color: TYPE_COLOR[order.type] }} />
          </Stack>
          <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.4 }}>{order.jobName}</Typography>
          {order.customerName && <Typography variant="caption" color="text.secondary" component="p">{order.customerName}</Typography>}
          <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.5 }}>{specsSummary(order)}</Typography>
          <Typography variant="caption" color="text.secondary">
            {formatDate(order.date)}
            {order.machineName && ` · ${order.machineName}`}
          </Typography>
        </CardContent>
      </CardActionArea>
      {order.status !== 'done' && order.status !== 'cancelled' && (
        <Stack direction="row" sx={{ px: 1, pb: 1, gap: 0.5, alignItems: 'center' }}>
          {next && next !== 'done' ? (
            <Button size="small" variant="contained" endIcon={<ArrowBackRounded />} onClick={() => move(next)} disabled={isLoading} sx={{ flex: 1 }}>
              {t(`production.status.${next}`)}
            </Button>
          ) : null}
          {(order.status === 'printing' || order.status === 'finishing') && (
            <Button size="small" variant={order.status === 'finishing' ? 'contained' : 'outlined'} color="success" startIcon={<TaskAltRounded />} onClick={() => onComplete(order)} sx={{ flex: order.status === 'finishing' ? 1 : 'none' }}>
              {t('production.finish')}
            </Button>
          )}
          {prev && (
            <Tooltip title={t('production.backTo', { status: t(`production.status.${prev}`) })}>
              <IconButton size="small" onClick={() => move(prev)} disabled={isLoading} aria-label={t('production.backTo', { status: t(`production.status.${prev}`) })}>
                <UndoRounded fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      )}
    </Card>
  );
}

export default function ProductionBoardPage() {
  const { t } = useTranslation();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { data = [], isLoading, isError, refetch } = useGetProductionOrdersQuery();
  const [type, setType] = useState<ProductionType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [mobileTab, setMobileTab] = useState<ProductionStatus>('new');
  const [showCancelled, setShowCancelled] = useState(false);
  const [completing, setCompleting] = useState<ProductionOrder | null>(null);
  const [newMenu, setNewMenu] = useState<HTMLElement | null>(null);

  const filtered = useMemo(() => {
    const q = normalize(search);
    return data.filter(
      (o) => (type === 'all' || o.type === type) && (!q || normalize(o.jobName).includes(q) || o.number.includes(q) || normalize(o.customerName ?? '').includes(q)),
    );
  }, [data, type, search]);

  const columns = showCancelled ? (['new', 'printing', 'finishing', 'cancelled'] as ProductionStatus[]) : COLUMNS;
  const byStatus = (s: ProductionStatus) => {
    const list = filtered.filter((o) => o.status === s);
    return s === 'done' || s === 'cancelled' ? list.slice(0, DONE_LIMIT) : list.sort((a, b) => a.id - b.id);
  };
  const counts = Object.fromEntries(columns.map((s) => [s, filtered.filter((o) => o.status === s).length]));

  const column = (s: ProductionStatus) => (
    <Box key={s} sx={{ minWidth: 0 }}>
      {!isMobile && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5, px: 0.5 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: STATUS_COLOR[s] }} />
          <Typography sx={{ fontWeight: 800 }}>{t(`production.status.${s}`)}</Typography>
          <Chip size="small" label={formatNumber(counts[s] ?? 0)} />
        </Stack>
      )}
      <Stack spacing={1.25} sx={{ p: 1, borderRadius: 3, bgcolor: alpha(STATUS_COLOR[s], 0.06), minHeight: 160 }}>
        {isLoading && Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} variant="rounded" height={120} />)}
        {!isLoading && byStatus(s).length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', py: 4 }}>{t('production.emptyColumn')}</Typography>
        )}
        {byStatus(s).map((o) => <OrderCard key={o.id} order={o} onComplete={setCompleting} />)}
        {(s === 'done' || s === 'cancelled') && (counts[s] ?? 0) > DONE_LIMIT && (
          <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>{t('production.showingLatest', { count: DONE_LIMIT })}</Typography>
        )}
      </Stack>
    </Box>
  );

  return (
    <>
      <PageHeader
        title={t('nav.productionOrders')}
        subtitle={t('production.subtitle')}
        actions={
          <>
            <Button variant="outlined" startIcon={<SettingsRounded />} component={RouterLink} to="/production-orders/settings">{t('production.settings')}</Button>
            <Button variant="contained" startIcon={<AddRounded />} onClick={(e) => setNewMenu(e.currentTarget)} aria-haspopup="menu">{t('production.new')}</Button>
            <Menu anchorEl={newMenu} open={Boolean(newMenu)} onClose={() => setNewMenu(null)}>
              {(['offset', 'banner', 'photocopy'] as const).map((k) => (
                <MenuItem key={k} onClick={() => navigate(`/production-orders/new?type=${k}`)}>{t('production.newOf', { type: t(`production.types.${k}`) })}</MenuItem>
              ))}
            </Menu>
          </>
        }
      />

      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2.5, alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
          <ToggleButtonGroup size="small" exclusive color="primary" value={type} onChange={(_, v) => v && setType(v)} sx={{ bgcolor: 'background.paper' }}>
            <ToggleButton value="all" sx={{ px: 2 }}>{t('customers.filterAll')}</ToggleButton>
            {(['offset', 'banner', 'photocopy'] as const).map((k) => (
              <ToggleButton key={k} value={k} sx={{ px: 2 }}>{t(`production.types.${k}`)}</ToggleButton>
            ))}
          </ToggleButtonGroup>
          <TextField
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('production.searchPlaceholder')}
            sx={{ bgcolor: 'background.paper', minWidth: 260 }}
            slotProps={{ htmlInput: { 'aria-label': t('common.search') }, input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }}
          />
        </Stack>
        <Button size="small" color={showCancelled ? 'error' : 'inherit'} onClick={() => setShowCancelled((v) => !v)}>
          {showCancelled ? t('production.hideCancelled') : t('production.showCancelled', { count: data.filter((o) => o.status === 'cancelled').length })}
        </Button>
      </Stack>

      {isError ? (
        <ErrorState onRetry={refetch} />
      ) : isMobile ? (
        <>
          <Tabs value={columns.includes(mobileTab) ? mobileTab : 'new'} onChange={(_, v) => setMobileTab(v)} variant="fullWidth" sx={{ mb: 1.5 }} indicatorColor="secondary">
            {columns.map((s) => (
              <Tab key={s} value={s} sx={{ fontWeight: 700, minWidth: 0, px: 0.5 }} label={`${t(`production.status.${s}`)} (${formatNumber(counts[s] ?? 0)})`} />
            ))}
          </Tabs>
          {column(columns.includes(mobileTab) ? mobileTab : 'new')}
        </>
      ) : (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))`, alignItems: 'start' }}>
          {columns.map(column)}
        </Box>
      )}

      {completing && <CompleteDialog order={completing} onClose={() => setCompleting(null)} />}
    </>
  );
}
