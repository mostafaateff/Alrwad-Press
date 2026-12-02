import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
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
  FormControlLabel,
  Radio,
  RadioGroup,
  Stack,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/form/FormTextField';
import { BalanceText } from '../../components/BalanceText';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError, useCreateAdjustmentMutation } from '../../services/api';
import type { Customer } from '../../types/domain';
import { adjustmentSchema, todayIso, type AdjustmentFormValues } from './customerSchemas';

interface AdjustmentDialogProps {
  open: boolean;
  onClose: () => void;
  customer: Customer;
}

const defaults = (): AdjustmentFormValues => ({
  direction: 'decrease',
  amount: '',
  date: todayIso(),
  reason: '',
});

export function AdjustmentDialog({ open, onClose, customer }: AdjustmentDialogProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const dispatch = useAppDispatch();
  const [createAdjustment, { isLoading }] = useCreateAdjustmentMutation();

  const { control, handleSubmit, reset, setError, formState } = useForm<
    AdjustmentFormValues,
    unknown,
    z.output<typeof adjustmentSchema>
  >({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: defaults(),
  });

  useEffect(() => {
    if (open) reset(defaults());
  }, [open, reset]);

  const [direction, amountRaw] = useWatch({ control, name: ['direction', 'amount'] });
  const amount = Number(amountRaw) || 0;
  const balanceAfter = customer.balance + (direction === 'increase' ? amount : -amount);

  const onSubmit = handleSubmit(async (values) => {
    try {
      await createAdjustment({ customerId: customer.id, ...values }).unwrap();
      dispatch(showToast(t('adjustment.saved')));
      onClose();
    } catch (err) {
      const apiError = toApiError(err);
      if (apiError.fieldErrors) {
        Object.entries(apiError.fieldErrors).forEach(([field, message]) =>
          setError(field as keyof AdjustmentFormValues, { message }),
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
          {t('adjustment.title')}
          <Typography variant="body2" color="text.secondary">
            {customer.name}
          </Typography>
        </DialogTitle>

        <DialogContent dividers>
          <Alert severity="info" sx={{ mb: 2 }}>
            {t('adjustment.hint')}
          </Alert>
          {formState.errors.root?.message && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {formState.errors.root.message}
            </Alert>
          )}

          <Controller
            name="direction"
            control={control}
            render={({ field }) => (
              <RadioGroup value={field.value} onChange={(e) => field.onChange(e.target.value)} sx={{ mb: 2 }}>
                <FormControlLabel value="decrease" control={<Radio />} label={t('adjustment.decrease')} />
                <FormControlLabel value="increase" control={<Radio />} label={t('adjustment.increase')} />
              </RadioGroup>
            )}
          />

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <FormTextField control={control} name="amount" kind="money" label={t('payment.amount')} required />
            <FormTextField
              control={control}
              name="date"
              type="date"
              label={t('payment.date')}
              required
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayIso() } }}
            />
            <FormTextField
              control={control}
              name="reason"
              label={t('adjustment.reason')}
              required
              placeholder={t('adjustment.reasonPlaceholder')}
              sx={{ gridColumn: '1 / -1' }}
            />
          </Box>

          <Stack
            direction="row"
            sx={{ mt: 2.5, p: 2, borderRadius: 3, bgcolor: 'background.default', border: 1, borderColor: 'divider', justifyContent: 'space-between' }}
          >
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{t('payment.balanceAfter')}</Typography>
            <BalanceText value={balanceAfter} showLabel />
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={isLoading}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="contained" loading={isLoading}>
            {t('adjustment.submit')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
