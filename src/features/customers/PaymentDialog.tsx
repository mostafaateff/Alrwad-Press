import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/form/FormTextField';
import { BalanceText } from '../../components/BalanceText';
import { showToast, useAppDispatch } from '../../app/store';
import {
  toApiError,
  useCreatePaymentMutation,
  useGetAccountsQuery,
  useGetCustomerOrdersQuery,
} from '../../services/api';
import type { Customer } from '../../types/domain';
import { formatMoney } from '../../utils/format';
import { paymentSchema, todayIso, type PaymentFormValues } from './customerSchemas';

interface PaymentDialogProps {
  open: boolean;
  onClose: () => void;
  customer: Customer;
  /** Pre-select an order (from the order page). */
  defaultOrderId?: number | null;
}

const defaults = (orderId?: number | null): PaymentFormValues => ({
  amount: '',
  accountId: '1',
  orderId: orderId ? String(orderId) : '',
  paidAt: todayIso(),
  reference: '',
  notes: '',
});

export function PaymentDialog({ open, onClose, customer, defaultOrderId }: PaymentDialogProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const dispatch = useAppDispatch();

  const { data: accounts = [] } = useGetAccountsQuery(undefined, { skip: !open });
  const { data: orders = [] } = useGetCustomerOrdersQuery(customer.id, { skip: !open });
  const openOrders = useMemo(() => orders.filter((o) => o.remaining > 0 && o.status !== 'cancelled'), [orders]);

  const [createPayment, { isLoading }] = useCreatePaymentMutation();

  const { control, handleSubmit, reset, setError, formState } = useForm<
    PaymentFormValues,
    unknown,
    z.output<typeof paymentSchema>
  >({
    resolver: zodResolver(paymentSchema),
    defaultValues: defaults(defaultOrderId),
  });

  useEffect(() => {
    if (open) reset(defaults(defaultOrderId));
  }, [open, reset, defaultOrderId]);

  const [amountRaw, orderIdRaw] = useWatch({ control, name: ['amount', 'orderId'] });
  const amount = Number(amountRaw) || 0;
  const selectedOrder = openOrders.find((o) => String(o.id) === orderIdRaw);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createPayment({ customerId: customer.id, ...values }).unwrap();
      dispatch(showToast(t('payment.saved', { amount: formatMoney(values.amount) })));
      onClose();
    } catch (err) {
      const apiError = toApiError(err);
      if (apiError.fieldErrors) {
        Object.entries(apiError.fieldErrors).forEach(([field, message]) =>
          setError(field as keyof PaymentFormValues, { message }),
        );
      } else {
        setError('root', { message: apiError.message });
      }
    }
  });

  return (
    <Dialog open={open} onClose={() => !isLoading && onClose()} fullScreen={fullScreen} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={onSubmit} noValidate>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {t('payment.title')}
          <Typography variant="body2" color="text.secondary">
            {customer.name}
          </Typography>
        </DialogTitle>

        <DialogContent dividers>
          {formState.errors.root?.message && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {formState.errors.root.message}
            </Alert>
          )}

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormTextField control={control} name="amount" kind="money" label={t('payment.amount')} required autoFocus />
            <FormTextField control={control} name="accountId" select label={t('payment.account')} required>
              {accounts.map((a) => (
                <MenuItem key={a.id} value={String(a.id)}>
                  {a.name}
                </MenuItem>
              ))}
            </FormTextField>

            <FormTextField
              control={control}
              name="orderId"
              select
              label={t('payment.order')}
              // '' means "on account"; displayEmpty makes that option render as the selected value.
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
              helperText={
                selectedOrder
                  ? t('payment.orderRemaining', { amount: formatMoney(selectedOrder.remaining) })
                  : t('payment.onAccountHint')
              }
              sx={{ gridColumn: '1 / -1' }}
            >
              <MenuItem value="">{t('payment.onAccount')}</MenuItem>
              {openOrders.map((o) => (
                <MenuItem key={o.id} value={String(o.id)}>
                  #{o.orderNumber} — {t('orders.remaining')} {formatMoney(o.remaining)}
                </MenuItem>
              ))}
            </FormTextField>

            <FormTextField
              control={control}
              name="paidAt"
              type="date"
              label={t('payment.date')}
              required
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }}
            />
            <FormTextField control={control} name="reference" label={t('payment.reference')} helperText={t('payment.referenceHint')} />
            <FormTextField control={control} name="notes" label={t('customerForm.notes')} sx={{ gridColumn: '1 / -1' }} />
          </Box>

          <Stack
            spacing={1}
            sx={{ mt: 2.5, p: 2, borderRadius: 3, bgcolor: 'background.default', border: 1, borderColor: 'divider' }}
          >
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2" color="text.secondary">{t('payment.currentBalance')}</Typography>
              <BalanceText value={customer.balance} showLabel />
            </Stack>
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('payment.balanceAfter')}</Typography>
              <BalanceText value={customer.balance - amount} showLabel />
            </Stack>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="contained" color="secondary" loading={isLoading}>
            {t('payment.submit')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
