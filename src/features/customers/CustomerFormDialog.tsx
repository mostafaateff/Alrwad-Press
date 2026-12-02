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
  Divider,
  FormControlLabel,
  Radio,
  RadioGroup,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import { FormTextField } from '../../components/form/FormTextField';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError, useCreateCustomerMutation, useUpdateCustomerMutation } from '../../services/api';
import type { Customer } from '../../types/domain';
import {
  createCustomerSchema,
  emptyCustomerForm,
  type CustomerFormValues,
} from './customerSchemas';

interface CustomerFormDialogProps {
  open: boolean;
  onClose: () => void;
  /** Present = edit mode. */
  customer?: Customer | null;
  onSaved?: (customer: Customer) => void;
}

const toFormValues = (c: Customer): CustomerFormValues => ({
  name: c.name,
  phone: c.phone,
  phone2: c.phone2 ?? '',
  type: c.type,
  taxNumber: c.taxNumber ?? '',
  address: c.address ?? '',
  notes: c.notes ?? '',
  creditLimit: c.creditLimit === null ? '' : String(c.creditLimit),
  openingBalance: '',
  openingBalanceDirection: 'owes',
});

export function CustomerFormDialog({ open, onClose, customer, onSaved }: CustomerFormDialogProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const dispatch = useAppDispatch();
  const isEdit = Boolean(customer);

  const [createCustomer, createState] = useCreateCustomerMutation();
  const [updateCustomer, updateState] = useUpdateCustomerMutation();
  const isSaving = createState.isLoading || updateState.isLoading;

  const {
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<CustomerFormValues, unknown, z.output<typeof createCustomerSchema>>({
    resolver: zodResolver(createCustomerSchema),
    defaultValues: emptyCustomerForm,
  });

  const type = useWatch({ control, name: 'type' });

  useEffect(() => {
    if (open) reset(customer ? toFormValues(customer) : emptyCustomerForm);
  }, [open, customer, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const { openingBalance, openingBalanceDirection, ...data } = values;
    try {
      const saved = isEdit
        ? await updateCustomer({ id: customer!.id, data }).unwrap()
        : await createCustomer({ ...data, openingBalance, openingBalanceDirection }).unwrap();
      dispatch(showToast(isEdit ? t('customerForm.updated') : t('customerForm.created')));
      onSaved?.(saved);
      onClose();
    } catch (err) {
      const apiError = toApiError(err);
      if (apiError.fieldErrors) {
        Object.entries(apiError.fieldErrors).forEach(([field, message]) =>
          setError(field as keyof CustomerFormValues, { message }),
        );
      } else {
        setError('root', { message: apiError.message });
      }
    }
  });

  const handleClose = () => {
    if (isSaving) return;
    if (isDirty && !window.confirm(t('common.discardChanges'))) return;
    onClose();
  };

  return (
    <Dialog open={open} onClose={handleClose} fullScreen={fullScreen} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={onSubmit} noValidate>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {isEdit ? t('customerForm.editTitle') : t('customerForm.addTitle')}
        </DialogTitle>

        <DialogContent dividers>
          {errors.root?.message && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {errors.root.message}
            </Alert>
          )}

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            <Box sx={{ gridColumn: '1 / -1' }}>
              <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
                {t('customers.type')}
              </Typography>
              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <ToggleButtonGroup
                    exclusive
                    color="primary"
                    size="small"
                    value={field.value}
                    onChange={(_, v) => v && field.onChange(v)}
                  >
                    <ToggleButton value="individual" sx={{ px: 3 }}>{t('customerType.individual')}</ToggleButton>
                    <ToggleButton value="company" sx={{ px: 3 }}>{t('customerType.company')}</ToggleButton>
                  </ToggleButtonGroup>
                )}
              />
            </Box>

            <FormTextField control={control} name="name" label={t('customers.name')} required autoFocus sx={{ gridColumn: '1 / -1' }} />
            <FormTextField control={control} name="phone" kind="phone" label={t('customers.phone')} required placeholder="01xxxxxxxxx" />
            <FormTextField control={control} name="phone2" kind="phone" label={t('customerForm.phone2')} placeholder="01xxxxxxxxx" />

            {type === 'company' && (
              <>
                <FormTextField
                  control={control}
                  name="taxNumber"
                  label={t('customerForm.taxNumber')}
                  helperText={t('customerForm.taxNumberHint')}
                  slotProps={{ htmlInput: { dir: 'ltr', inputMode: 'numeric', style: { textAlign: 'right' } } }}
                />
                <FormTextField control={control} name="address" label={t('customerForm.address')} />
              </>
            )}

            <FormTextField
              control={control}
              name="creditLimit"
              kind="money"
              label={t('customerForm.creditLimit')}
              helperText={t('customerForm.creditLimitHint')}
              sx={{ gridColumn: '1 / -1' }}
            />

            <FormTextField control={control} name="notes" label={t('customerForm.notes')} multiline minRows={2} sx={{ gridColumn: '1 / -1' }} />
          </Box>

          {!isEdit && (
            <>
              <Divider sx={{ my: 2.5 }} />
              <Typography variant="subtitle2">{t('customerForm.openingBalance')}</Typography>
              <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1.5 }}>
                {t('customerForm.openingBalanceHint')}
              </Typography>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, alignItems: 'start' }}>
                <FormTextField control={control} name="openingBalance" kind="money" label={t('customerForm.amount')} placeholder="0" />
                <Controller
                  name="openingBalanceDirection"
                  control={control}
                  render={({ field }) => (
                    <RadioGroup row value={field.value} onChange={(e) => field.onChange(e.target.value)}>
                      <FormControlLabel value="owes" control={<Radio size="small" />} label={t('customerForm.directionOwes')} />
                      <FormControlLabel value="credit" control={<Radio size="small" />} label={t('customerForm.directionCredit')} />
                    </RadioGroup>
                  )}
                />
              </Box>
            </>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={handleClose} color="inherit" disabled={isSaving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="contained" loading={isSaving}>
            {isEdit ? t('common.saveChanges') : t('customers.add')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
