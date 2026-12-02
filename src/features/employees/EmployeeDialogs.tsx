import { useEffect } from 'react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { z } from 'zod';
import dayjs from 'dayjs';
import {
  Alert,
  Box,
  Button,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { useTranslation } from 'react-i18next';
import { FormDialog } from '../../components/FormDialog';
import { FormTextField } from '../../components/form/FormTextField';
import { showToast, useAppDispatch } from '../../app/store';
import { toApiError } from '../../services/api';
import {
  useCreateAdvanceMutation,
  useCreatePayslipMutation,
  useGetEmployeesQuery,
  useGetPayslipContextQuery,
  useSaveEmployeeMutation,
} from '../../services/employeesApi';
import { useGetTreasuryAccountsQuery } from '../../services/treasuryApi';
import { ADDITION_TYPES, type Employee, type PayslipLineType } from '../../types/employees';
import { formatMoney } from '../../utils/format';
import {
  advanceSchema,
  employeeSchema,
  payslipSchema,
  todayIso,
  type AdvanceFormValues,
  type EmployeeFormValues,
  type PayslipFormValues,
} from './employeeSchemas';

const applyErrors = (err: unknown, setError: (name: never, e: { message: string }) => void) => {
  const e = toApiError(err);
  if (e.fieldErrors) Object.entries(e.fieldErrors).forEach(([f, message]) => setError(f as never, { message }));
  else setError('root' as never, { message: e.message });
};

const dateSlot = { inputLabel: { shrink: true }, htmlInput: { max: todayIso() } };

function useAccountOptions(open: boolean) {
  const { data = [] } = useGetTreasuryAccountsQuery(undefined, { skip: !open });
  return data.filter((a) => a.isActive);
}

// ============================================================================ employee form

const emptyEmployee: EmployeeFormValues = {
  name: '',
  phone: '',
  jobTitle: '',
  nationalId: '',
  address: '',
  payType: 'monthly',
  rate: '',
  hireDate: todayIso(),
  isInsured: false,
  insuranceNumber: '',
  notes: '',
};

export function EmployeeFormDialog({
  open,
  onClose,
  employee,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  employee?: Employee | null;
  onSaved?: (e: Employee) => void;
}) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const [save, { isLoading }] = useSaveEmployeeMutation();
  const { control, handleSubmit, reset, setError, formState } = useForm<EmployeeFormValues, unknown, z.output<typeof employeeSchema>>({
    resolver: zodResolver(employeeSchema),
    defaultValues: emptyEmployee,
  });

  useEffect(() => {
    if (!open) return;
    reset(
      employee
        ? {
            name: employee.name,
            phone: employee.phone ?? '',
            jobTitle: employee.jobTitle,
            nationalId: employee.nationalId ?? '',
            address: employee.address ?? '',
            payType: employee.payType,
            rate: String(employee.rate),
            hireDate: employee.hireDate,
            isInsured: employee.isInsured,
            insuranceNumber: employee.insuranceNumber ?? '',
            notes: employee.notes ?? '',
          }
        : { ...emptyEmployee, hireDate: todayIso() },
    );
  }, [open, employee, reset]);

  const [payType, isInsured] = useWatch({ control, name: ['payType', 'isInsured'] });

  const submit = handleSubmit(async (data) => {
    try {
      const saved = await save({ id: employee?.id, data }).unwrap();
      dispatch(showToast(employee ? t('customerForm.updated') : t('employees.created')));
      onSaved?.(saved);
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <FormDialog
      open={open}
      title={employee ? t('employees.editTitle') : t('employees.addTitle')}
      saving={isLoading}
      submitLabel={employee ? t('common.saveChanges') : t('employees.add')}
      rootError={formState.errors.root?.message}
      onClose={onClose}
      onSubmit={submit}
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        <FormTextField control={control} name="name" required autoFocus label={t('employees.name')} />
        <FormTextField control={control} name="jobTitle" required label={t('employees.jobTitle')} placeholder="فني أوفست، مصمم…" />
        <FormTextField control={control} name="phone" kind="phone" label={t('customers.phone')} />
        <FormTextField control={control} name="hireDate" type="date" label={t('employees.hireDate')} slotProps={dateSlot} />

        <Box sx={{ gridColumn: '1 / -1' }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('employees.payType')}</Typography>
          <Controller
            name="payType"
            control={control}
            render={({ field }) => (
              <ToggleButtonGroup exclusive size="small" color="primary" value={field.value} onChange={(_, v) => v && field.onChange(v)}>
                {(['monthly', 'weekly', 'daily'] as const).map((k) => (
                  <ToggleButton key={k} value={k} sx={{ px: 3 }}>{t(`employees.payTypes.${k}`)}</ToggleButton>
                ))}
              </ToggleButtonGroup>
            )}
          />
        </Box>
        <FormTextField control={control} name="rate" kind="money" required label={t(`employees.rateLabel.${payType}`)} />
        <FormTextField
          control={control}
          name="nationalId"
          label={t('employees.nationalId')}
          slotProps={{ htmlInput: { inputMode: 'numeric', dir: 'ltr', maxLength: 14, style: { textAlign: 'right' } } }}
        />
        <FormTextField control={control} name="address" label={t('customerForm.address')} sx={{ gridColumn: '1 / -1' }} />

        <Controller
          name="isInsured"
          control={control}
          render={({ field }) => (
            <FormControlLabel
              control={<Switch checked={field.value} onChange={(e) => field.onChange(e.target.checked)} />}
              label={t('employees.isInsured')}
            />
          )}
        />
        {isInsured && <FormTextField control={control} name="insuranceNumber" required label={t('employees.insuranceNumber')} />}
        <FormTextField control={control} name="notes" multiline minRows={2} label={t('customerForm.notes')} sx={{ gridColumn: '1 / -1' }} />
      </Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 1.5 }}>{t('employees.documentsHint')}</Typography>
    </FormDialog>
  );
}

// ============================================================================ advance

export function AdvanceDialog({ open, onClose, employeeId }: { open: boolean; onClose: () => void; employeeId?: number | null }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const accounts = useAccountOptions(open);
  const { data: employees = [] } = useGetEmployeesQuery(undefined, { skip: !open });
  const [save, { isLoading }] = useCreateAdvanceMutation();
  const defaults = (): AdvanceFormValues => ({
    employeeId: employeeId ? String(employeeId) : '',
    accountId: '1',
    amount: '',
    mode: 'once',
    installments: '2',
    date: todayIso(),
    note: '',
  });
  const { control, handleSubmit, reset, setError, formState } = useForm<AdvanceFormValues, unknown, z.output<typeof advanceSchema>>({
    resolver: zodResolver(advanceSchema),
    defaultValues: defaults(),
  });
  useEffect(() => {
    if (open) reset(defaults());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only on open
  }, [open, employeeId]);
  const [empId, amountRaw, mode, installmentsRaw] = useWatch({ control, name: ['employeeId', 'amount', 'mode', 'installments'] });
  const employee = employees.find((e) => String(e.id) === empId);
  const amount = Number(amountRaw) || 0;
  const count = Number(installmentsRaw) || 0;

  const submit = handleSubmit(async (v) => {
    try {
      await save(v).unwrap();
      dispatch(showToast(t('treasury.advanceSaved', { amount: formatMoney(v.amount) })));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <FormDialog open={open} title={t('employees.advanceTitle')} subtitle={employee?.name} saving={isLoading} submitLabel={t('common.save')} submitColor="warning" rootError={formState.errors.root?.message} onClose={onClose} onSubmit={submit}>
      <Alert severity="info" sx={{ mb: 2 }}>{t('treasury.advanceHint')}</Alert>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
        {!employeeId && (
          <FormTextField control={control} name="employeeId" select required label={t('treasury.employee')} sx={{ gridColumn: '1 / -1' }}>
            {employees.filter((e) => e.isActive).map((e) => (
              <MenuItem key={e.id} value={String(e.id)}>{e.name} — {e.jobTitle}</MenuItem>
            ))}
          </FormTextField>
        )}
        <FormTextField control={control} name="amount" kind="money" required autoFocus label={t('payment.amount')} />
        <FormTextField control={control} name="accountId" select required label={t('suppliers.payFrom')}>
          {accounts.map((a) => (
            <MenuItem key={a.id} value={String(a.id)}>{a.name} — {formatMoney(a.balance)}</MenuItem>
          ))}
        </FormTextField>
        <Box sx={{ gridColumn: '1 / -1' }}>
          <Typography variant="subtitle2">{t('employees.deductHow')}</Typography>
          <Controller
            name="mode"
            control={control}
            render={({ field }) => (
              <RadioGroup row value={field.value} onChange={(e) => field.onChange(e.target.value)}>
                <FormControlLabel value="once" control={<Radio size="small" />} label={t('employees.deductOnce')} />
                <FormControlLabel value="installments" control={<Radio size="small" />} label={t('employees.deductInstallments')} />
              </RadioGroup>
            )}
          />
        </Box>
        {mode === 'installments' && (
          <FormTextField
            control={control}
            name="installments"
            kind="money"
            label={t('employees.installmentsCount')}
            helperText={amount > 0 && count >= 2 ? t('employees.installmentEach', { amount: formatMoney(Math.ceil((amount / count) * 100) / 100) }) : undefined}
          />
        )}
        <FormTextField control={control} name="date" type="date" label={t('payment.date')} slotProps={dateSlot} />
        <FormTextField control={control} name="note" label={t('customerForm.notes')} sx={{ gridColumn: '1 / -1' }} />
      </Box>
      {employee && (
        <Typography variant="body2" sx={{ mt: 2 }} color={employee.advancesBalance > 0 ? 'warning.main' : 'text.secondary'}>
          {employee.advancesBalance > 0
            ? t('employees.balanceAfterAdvance', { current: formatMoney(employee.advancesBalance), after: formatMoney(employee.advancesBalance + amount) })
            : t('treasury.noAdvances', { name: employee.name })}
        </Typography>
      )}
    </FormDialog>
  );
}

// ============================================================================ payslip

const LINE_TYPES: PayslipLineType[] = ['bonus', 'incentive', 'overtime', 'deduction', 'absence', 'penalty'];

/** Saturday that starts the Egyptian work week containing `d`. */
const weekStart = (d: dayjs.Dayjs) => d.subtract((d.day() + 1) % 7, 'day');

const periodDefaults = (employee: Employee, nextStart: string | null) => {
  if (employee.payType === 'monthly') {
    const month = nextStart ? dayjs(nextStart).format('YYYY-MM') : dayjs().format('YYYY-MM');
    return { month, periodStart: '', periodEnd: '', days: '', baseAmount: String(employee.rate) };
  }
  if (employee.payType === 'weekly') {
    const start = nextStart ? dayjs(nextStart) : weekStart(dayjs());
    return { month: '', periodStart: start.format('YYYY-MM-DD'), periodEnd: start.add(6, 'day').format('YYYY-MM-DD'), days: '', baseAmount: String(employee.rate) };
  }
  const start = nextStart && dayjs(nextStart).isBefore(dayjs()) ? dayjs(nextStart) : dayjs().subtract(5, 'day');
  const end = dayjs();
  const days = end.diff(start, 'day') + 1;
  return { month: '', periodStart: start.format('YYYY-MM-DD'), periodEnd: end.format('YYYY-MM-DD'), days: String(days), baseAmount: String(days * employee.rate) };
};

export function PayslipDialog({ open, onClose, employeeId: fixedEmployeeId }: { open: boolean; onClose: () => void; employeeId?: number | null }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const accounts = useAccountOptions(open);
  const { data: employees = [] } = useGetEmployeesQuery(undefined, { skip: !open });
  const [save, { isLoading }] = useCreatePayslipMutation();

  const { control, handleSubmit, reset, setValue, setError, formState } = useForm<PayslipFormValues, unknown, z.output<typeof payslipSchema>>({
    resolver: zodResolver(payslipSchema),
    defaultValues: {
      employeeId: fixedEmployeeId ? String(fixedEmployeeId) : '',
      payType: 'monthly',
      month: '',
      periodStart: '',
      periodEnd: '',
      days: '',
      baseAmount: '',
      lines: [],
      advanceDeduction: '',
      accountId: '1',
      date: todayIso(),
      note: '',
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const [employeeIdRaw, payType, daysRaw, baseRaw, lines, advRaw] = useWatch({
    control,
    name: ['employeeId', 'payType', 'days', 'baseAmount', 'lines', 'advanceDeduction'],
  });
  const employee = employees.find((e) => String(e.id) === employeeIdRaw) ?? null;
  const { data: context, isFetching: contextLoading } = useGetPayslipContextQuery(employee?.id ?? 0, { skip: !open || !employee });

  // Reset when opened.
  useEffect(() => {
    if (open) reset({ employeeId: fixedEmployeeId ? String(fixedEmployeeId) : '', payType: 'monthly', month: '', periodStart: '', periodEnd: '', days: '', baseAmount: '', lines: [], advanceDeduction: '', accountId: '1', date: todayIso(), note: '' });
  }, [open, fixedEmployeeId, reset]);

  // Pre-fill period, base and advance deduction once the employee and its context are known.
  useEffect(() => {
    if (!employee || !context || contextLoading) return;
    const p = periodDefaults(employee, context.nextPeriodStart);
    setValue('payType', employee.payType);
    setValue('month', p.month);
    setValue('periodStart', p.periodStart);
    setValue('periodEnd', p.periodEnd);
    setValue('days', p.days);
    setValue('baseAmount', p.baseAmount);
    setValue('advanceDeduction', context.suggestedAdvanceDeduction ? String(context.suggestedAdvanceDeduction) : '');
  }, [employee, context, contextLoading, setValue]);

  // Daily workers: base always follows days × daily rate.
  useEffect(() => {
    if (employee?.payType === 'daily') {
      const days = Number(daysRaw) || 0;
      setValue('baseAmount', days ? String(Math.round(days * employee.rate * 100) / 100) : '');
    }
  }, [daysRaw, employee, setValue]);

  const base = Number(baseRaw) || 0;
  const additions = (lines ?? []).filter((l) => ADDITION_TYPES.includes(l.type)).reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const deductions = (lines ?? []).filter((l) => !ADDITION_TYPES.includes(l.type)).reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const adv = Number(advRaw) || 0;
  const net = Math.round((base + additions - deductions - adv) * 100) / 100;

  const submit = handleSubmit(async (v) => {
    try {
      const slip = await save(v).unwrap();
      dispatch(showToast(t('employees.payslipSaved', { name: slip.employeeName, amount: formatMoney(slip.net) })));
      onClose();
    } catch (err) {
      applyErrors(err, setError as never);
    }
  });

  return (
    <FormDialog
      open={open}
      title={t('employees.payslipTitle')}
      subtitle={employee ? `${employee.name} — ${t(`employees.payTypes.${employee.payType}`)} ${formatMoney(employee.rate)}` : undefined}
      saving={isLoading}
      submitLabel={t('employees.payslipSubmit')}
      submitColor="secondary"
      rootError={formState.errors.root?.message}
      maxWidth="md"
      onClose={onClose}
      onSubmit={submit}
    >
      {!fixedEmployeeId && (
        <FormTextField control={control} name="employeeId" select required label={t('treasury.employee')} sx={{ mb: 2 }}>
          {employees.filter((e) => e.isActive).map((e) => (
            <MenuItem key={e.id} value={String(e.id)}>
              {e.name} — {t(`employees.payTypes.${e.payType}`)}
            </MenuItem>
          ))}
        </FormTextField>
      )}

      {employee && (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
            {payType === 'monthly' ? (
              <FormTextField control={control} name="month" type="month" label={t('treasury.month')} slotProps={{ inputLabel: { shrink: true } }} />
            ) : (
              <>
                <FormTextField control={control} name="periodStart" type="date" label={t('employees.periodFrom')} slotProps={{ inputLabel: { shrink: true } }} />
                <FormTextField control={control} name="periodEnd" type="date" label={t('employees.periodTo')} slotProps={{ inputLabel: { shrink: true } }} />
              </>
            )}
            {payType === 'daily' && (
              <FormTextField control={control} name="days" kind="money" label={t('employees.daysWorked')} helperText={t('employees.dailyRate', { amount: formatMoney(employee.rate) })} />
            )}
            <FormTextField
              control={control}
              name="baseAmount"
              kind="money"
              label={t('employees.baseAmount')}
              disabled={payType === 'daily'}
              helperText={payType === 'daily' ? t('employees.baseDailyHint') : t('employees.baseEditableHint')}
            />
          </Box>

          <Divider sx={{ my: 2.5 }} />
          <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('employees.adjustments')}</Typography>
          <Stack spacing={1.5}>
            {fields.length === 0 && <Typography variant="body2" color="text.secondary">{t('employees.noAdjustments')}</Typography>}
            {fields.map((f, i) => {
              const isAddition = ADDITION_TYPES.includes(lines?.[i]?.type ?? 'bonus');
              return (
                <Stack key={f.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                  <FormTextField control={control} name={`lines.${i}.type`} select label={t('employees.lineType')} sx={{ flex: 1 }}>
                    {LINE_TYPES.map((lt) => (
                      <MenuItem key={lt} value={lt}>
                        <Box component="span" sx={{ color: ADDITION_TYPES.includes(lt) ? 'success.main' : 'error.main', fontWeight: 700, me: 1 }}>
                          {ADDITION_TYPES.includes(lt) ? '+' : '−'}
                        </Box>
                        {t(`employees.lineTypes.${lt}`)}
                      </MenuItem>
                    ))}
                  </FormTextField>
                  <FormTextField control={control} name={`lines.${i}.description`} label={t('treasury.description')} placeholder={t('employees.lineDescPlaceholder')} sx={{ flex: 1.6 }} />
                  <FormTextField
                    control={control}
                    name={`lines.${i}.amount`}
                    kind="money"
                    label={t('payment.amount')}
                    sx={{ flex: 1, '& input': { color: isAddition ? 'success.main' : 'error.main', fontWeight: 700 } }}
                  />
                  <IconButton onClick={() => remove(i)} aria-label={t('common.delete')} sx={{ mt: 0.25 }}>
                    <DeleteOutlineRounded />
                  </IconButton>
                </Stack>
              );
            })}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
            <Button size="small" color="success" startIcon={<AddRounded />} onClick={() => append({ type: 'bonus', description: '', amount: '' })}>{t('employees.addAddition')}</Button>
            <Button size="small" color="error" startIcon={<AddRounded />} onClick={() => append({ type: 'deduction', description: '', amount: '' })}>{t('employees.addDeduction')}</Button>
          </Stack>

          <Divider sx={{ my: 2.5 }} />
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' } }}>
            <FormTextField
              control={control}
              name="advanceDeduction"
              kind="money"
              label={t('employees.advanceDeduction')}
              disabled={!context?.advancesBalance}
              helperText={context?.advancesBalance ? t('employees.advanceOutstanding', { amount: formatMoney(context.advancesBalance) }) : t('employees.noAdvancesShort')}
            />
            <FormTextField control={control} name="accountId" select label={t('suppliers.payFrom')}>
              {accounts.map((a) => (
                <MenuItem key={a.id} value={String(a.id)}>{a.name} — {formatMoney(a.balance)}</MenuItem>
              ))}
            </FormTextField>
            <FormTextField control={control} name="date" type="date" label={t('employees.payDate')} slotProps={dateSlot} />
            <FormTextField control={control} name="note" label={t('customerForm.notes')} sx={{ gridColumn: '1 / -1' }} />
          </Box>

          <Stack spacing={0.75} sx={{ mt: 2.5, p: 2, borderRadius: 3, bgcolor: 'background.default', border: 1, borderColor: 'divider' }}>
            {[
              [t('employees.baseAmount'), formatMoney(base), undefined],
              [t('employees.totalAdditions'), `+ ${formatMoney(additions)}`, 'success.main'],
              [t('employees.totalDeductions'), `− ${formatMoney(deductions)}`, 'error.main'],
              [t('employees.advanceDeduction'), `− ${formatMoney(adv)}`, 'warning.main'],
            ].map(([label, value, color]) => (
              <Stack key={label} direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">{label}</Typography>
                <Typography variant="body2" sx={{ fontWeight: 700, color }}>{value}</Typography>
              </Stack>
            ))}
            <Divider />
            <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
              <Typography sx={{ fontWeight: 800 }}>{t('employees.net')}</Typography>
              <Typography variant="h6" sx={{ color: net < 0 ? 'error.main' : 'primary.main' }}>{formatMoney(net)}</Typography>
            </Stack>
          </Stack>
          {net < 0 && <Alert severity="error" sx={{ mt: 2 }}>{t('employees.negativeNet')}</Alert>}
        </>
      )}
    </FormDialog>
  );
}
