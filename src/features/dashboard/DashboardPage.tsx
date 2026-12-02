import { Link as RouterLink } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  CardHeader,
  Divider,
  LinearProgress,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import AssignmentRounded from '@mui/icons-material/AssignmentRounded';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { DepartmentChips, OrderStatusChip } from '../../components/OrderChips';
import { ORDER_STATUS_COLORS } from '../../components/orderColors';
import { ErrorState } from '../../components/States';
import { useGetDashboardSummaryQuery } from '../../services/api';
import { ORDER_STATUS_FLOW } from '../../types/domain';
import { formatDate, formatMoney, formatNumber, isOverdue } from '../../utils/format';

export default function DashboardPage() {
  const { t } = useTranslation();
  const { data, isLoading, isError, refetch } = useGetDashboardSummaryQuery();

  if (isError) return <ErrorState onRetry={refetch} />;

  const totalCash = data?.accounts.reduce((sum, a) => sum + a.balance, 0) ?? 0;
  const pipelineStatuses = ORDER_STATUS_FLOW.filter((s) => s !== 'delivered');
  const pipelineMax = Math.max(1, ...pipelineStatuses.map((s) => data?.ordersByStatus[s] ?? 0));

  return (
    <>
      <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle')} />

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' } }}>
        <StatCard
          loading={isLoading}
          label={t('dashboard.todayCollections')}
          value={formatMoney(data?.todayCollections ?? 0)}
          icon={<PaymentsRounded />}
          tone="success"
        />
        <StatCard
          loading={isLoading}
          label={t('dashboard.todayExpenses')}
          value={formatMoney(data?.todayExpenses ?? 0)}
          icon={<TrendingDownRounded />}
          tone="error"
        />
        <StatCard
          loading={isLoading}
          label={t('dashboard.totalReceivables')}
          value={formatMoney(data?.totalReceivables ?? 0)}
          icon={<AccountBalanceRounded />}
          tone="secondary"
        />
        <StatCard
          loading={isLoading}
          label={t('dashboard.activeOrders')}
          value={formatNumber(data?.activeOrders ?? 0)}
          icon={<AssignmentRounded />}
          tone="primary"
          footer={
            <Stack direction="row" spacing={2}>
              <Typography variant="caption" color="error.main" sx={{ fontWeight: 700 }}>
                {t('dashboard.overdue', { count: data?.overdueOrders ?? 0 })}
              </Typography>
              <Typography variant="caption" color="success.main" sx={{ fontWeight: 700 }}>
                {t('dashboard.readyForDelivery', { count: data?.readyForDelivery ?? 0 })}
              </Typography>
            </Stack>
          }
        />
      </Box>

      <Box sx={{ display: 'grid', gap: 2.5, mt: 2.5, gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' } }}>
        {/* Orders pipeline */}
        <Card>
          <CardHeader title={t('dashboard.ordersPipeline')} slotProps={{ title: { variant: 'h6' } }} />
          <CardContent sx={{ pt: 0 }}>
            <Stack spacing={1.75}>
              {pipelineStatuses.map((status) => {
                const count = data?.ordersByStatus[status] ?? 0;
                const color = ORDER_STATUS_COLORS[status];
                return (
                  <Stack key={status} direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <Typography variant="body2" sx={{ width: 110, flexShrink: 0, fontWeight: 600 }}>
                      {t(`orderStatus.${status}`)}
                    </Typography>
                    {isLoading ? (
                      <Skeleton sx={{ flex: 1 }} />
                    ) : (
                      <LinearProgress
                        variant="determinate"
                        value={(count / pipelineMax) * 100}
                        aria-label={t(`orderStatus.${status}`)}
                        sx={{
                          flex: 1,
                          height: 10,
                          borderRadius: 5,
                          bgcolor: alpha(color, 0.1),
                          '& .MuiLinearProgress-bar': { bgcolor: color, borderRadius: 5 },
                        }}
                      />
                    )}
                    <Typography variant="body2" sx={{ width: 24, textAlign: 'end', fontWeight: 700 }}>
                      {isLoading ? '' : formatNumber(count)}
                    </Typography>
                  </Stack>
                );
              })}
            </Stack>
          </CardContent>
        </Card>

        {/* Accounts */}
        <Card>
          <CardHeader title={t('dashboard.accounts')} slotProps={{ title: { variant: 'h6' } }} />
          <CardContent sx={{ pt: 0 }}>
            <Stack divider={<Divider flexItem />} spacing={1.5}>
              {isLoading
                ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} />)
                : data?.accounts.map((acc) => (
                    <Stack key={acc.id} direction="row" sx={{ justifyContent: 'space-between' }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {acc.name}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {formatMoney(acc.balance)}
                      </Typography>
                    </Stack>
                  ))}
            </Stack>
            <Box
              sx={(theme) => ({
                mt: 2.5,
                p: 2,
                borderRadius: 3,
                bgcolor: alpha(theme.palette.primary.main, 0.06),
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              })}
            >
              <Typography sx={{ fontWeight: 700 }}>{t('dashboard.totalCash')}</Typography>
              <Typography variant="h6" color="primary.main">
                {isLoading ? <Skeleton width={100} /> : formatMoney(totalCash)}
              </Typography>
            </Box>
          </CardContent>
        </Card>
      </Box>

      <Box sx={{ display: 'grid', gap: 2.5, mt: 2.5, gridTemplateColumns: { xs: '1fr', lg: '2fr 1fr' } }}>
        {/* Recent orders */}
        <Card>
          <CardHeader
            title={t('dashboard.recentOrders')}
            slotProps={{ title: { variant: 'h6' } }}
            action={
              <Button size="small" component={RouterLink} to="/orders">
                {t('common.viewAll')}
              </Button>
            }
          />
          <TableContainer>
            <Table size="small" sx={{ minWidth: 640 }}>
              <TableHead>
                <TableRow sx={{ '& th': { color: 'text.secondary', fontWeight: 700, bgcolor: 'background.default' } }}>
                  <TableCell>{t('orders.number')}</TableCell>
                  <TableCell>{t('orders.customer')}</TableCell>
                  <TableCell>{t('orders.departments')}</TableCell>
                  <TableCell>{t('orders.status')}</TableCell>
                  <TableCell>{t('orders.dueDate')}</TableCell>
                  <TableCell align="left">{t('orders.remaining')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {isLoading
                  ? Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell colSpan={6}>
                          <Skeleton />
                        </TableCell>
                      </TableRow>
                    ))
                  : data?.recentOrders.map((o) => (
                      <TableRow key={o.id} hover>
                        <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <span dir="ltr">#{o.orderNumber}</span>
                        </TableCell>
                        <TableCell sx={{ maxWidth: 200 }}>
                          <Typography variant="body2" noWrap>
                            {o.customerName}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <DepartmentChips departments={o.departments} />
                        </TableCell>
                        <TableCell>
                          <OrderStatusChip status={o.status} />
                        </TableCell>
                        <TableCell
                          sx={{
                            color: isOverdue(o.dueDate, o.status) ? 'error.main' : 'inherit',
                            fontWeight: isOverdue(o.dueDate, o.status) ? 700 : 400,
                          }}
                        >
                          {formatDate(o.dueDate)}
                        </TableCell>
                        <TableCell align="left" sx={{ fontWeight: 700, whiteSpace: 'nowrap', color: o.remaining > 0 ? 'error.main' : 'success.main' }}>
                          {formatMoney(o.remaining)}
                        </TableCell>
                      </TableRow>
                    ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>

        {/* Top debtors */}
        <Card>
          <CardHeader
            title={t('dashboard.topDebtors')}
            slotProps={{ title: { variant: 'h6' } }}
            action={
              <Button size="small" component={RouterLink} to="/customers">
                {t('common.viewAll')}
              </Button>
            }
          />
          <CardContent sx={{ pt: 0 }}>
            <Stack divider={<Divider flexItem />} spacing={1.5}>
              {isLoading
                ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} height={40} />)
                : data?.topDebtors.map((c) => (
                    <Stack key={c.id} direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                          {c.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" dir="ltr">
                          {c.phone}
                        </Typography>
                      </Box>
                      <Typography variant="body2" color="error.main" sx={{ fontWeight: 700, flexShrink: 0 }}>
                        {formatMoney(c.balance)}
                      </Typography>
                    </Stack>
                  ))}
            </Stack>
          </CardContent>
        </Card>
      </Box>
    </>
  );
}
