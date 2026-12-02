import { z } from 'zod';
import dayjs from 'dayjs';

const MONEY = /^\d+(\.\d{1,2})?$/;
const EGYPT_MOBILE = /^01[0125]\d{8}$/;

const money = (msg: string) =>
  z
    .string()
    .trim()
    .refine((v) => MONEY.test(v) && Number(v) > 0, msg)
    .transform(Number);

const moneyOrZero = z
  .string()
  .trim()
  .refine((v) => v === '' || MONEY.test(v), 'اكتب رقم صحيح')
  .transform((v) => (v === '' ? 0 : Number(v)));

const optionalText = (max: number) => z.string().trim().max(max).transform((v) => (v === '' ? null : v));

const isoDate = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && dayjs(v).isValid(), 'التاريخ غير صحيح');
const pastDate = isoDate.refine((v) => !dayjs(v).isAfter(dayjs(), 'day'), 'ما ينفعش تاريخ في المستقبل');

// ---------------------------------------------------------------------------- employee

export const employeeSchema = z
  .object({
    name: z.string().trim().min(2, 'اكتب الاسم').max(100),
    phone: z
      .string()
      .transform((v) => v.replace(/\D/g, ''))
      .refine((v) => v === '' || EGYPT_MOBILE.test(v), 'رقم موبايل غير صحيح')
      .transform((v) => (v === '' ? null : v)),
    jobTitle: z.string().trim().min(2, 'اكتب الوظيفة').max(60),
    nationalId: z
      .string()
      .transform((v) => v.replace(/\D/g, ''))
      .refine((v) => v === '' || /^[23]\d{13}$/.test(v), 'الرقم القومي 14 رقم')
      .transform((v) => (v === '' ? null : v)),
    address: optionalText(250),
    payType: z.enum(['monthly', 'weekly', 'daily']),
    rate: money('اكتب المبلغ'),
    hireDate: pastDate,
    isInsured: z.boolean(),
    insuranceNumber: optionalText(30),
    notes: optionalText(500),
  })
  .refine((v) => !v.isInsured || Boolean(v.insuranceNumber), { path: ['insuranceNumber'], message: 'اكتب الرقم التأميني' });
export type EmployeeFormValues = z.input<typeof employeeSchema>;

// ---------------------------------------------------------------------------- advance

export const advanceSchema = z.object({
  employeeId: z.string().min(1, 'اختار العامل').transform(Number),
  accountId: z.string().min(1, 'اختار الخزنة').transform(Number),
  amount: money('اكتب مبلغ السلفة'),
  mode: z.enum(['once', 'installments']),
  installments: z.string().trim(),
  date: pastDate,
  note: optionalText(250),
})
  .superRefine((v, ctx) => {
    if (v.mode === 'installments' && !(/^\d+$/.test(v.installments) && Number(v.installments) >= 2 && Number(v.installments) <= 24)) {
      ctx.addIssue({ code: 'custom', path: ['installments'], message: 'من 2 لـ 24 قسط' });
    }
  })
  .transform(({ mode, installments, ...v }) => ({ ...v, installments: mode === 'once' ? 1 : Number(installments) }));
export type AdvanceFormValues = z.input<typeof advanceSchema>;

// ---------------------------------------------------------------------------- payslip

export const payslipSchema = z
  .object({
    employeeId: z.string().min(1, 'اختار العامل'),
    payType: z.enum(['monthly', 'weekly', 'daily']),
    month: z.string(),
    periodStart: z.string(),
    periodEnd: z.string(),
    days: z.string().trim(),
    baseAmount: moneyOrZero,
    lines: z.array(
      z.object({
        type: z.enum(['bonus', 'incentive', 'overtime', 'deduction', 'absence', 'penalty']),
        description: optionalText(120),
        amount: money('اكتب المبلغ'),
      }),
    ),
    advanceDeduction: moneyOrZero,
    accountId: z.string().min(1, 'اختار الخزنة').transform(Number),
    date: pastDate,
    note: optionalText(250),
  })
  .superRefine((v, ctx) => {
    if (v.payType === 'monthly' && !/^\d{4}-\d{2}$/.test(v.month)) ctx.addIssue({ code: 'custom', path: ['month'], message: 'اختار الشهر' });
    if (v.payType !== 'monthly') {
      if (!isoDate.safeParse(v.periodStart).success) ctx.addIssue({ code: 'custom', path: ['periodStart'], message: 'اختار التاريخ' });
      if (!isoDate.safeParse(v.periodEnd).success) ctx.addIssue({ code: 'custom', path: ['periodEnd'], message: 'اختار التاريخ' });
      if (v.periodStart && v.periodEnd && v.periodStart > v.periodEnd) ctx.addIssue({ code: 'custom', path: ['periodEnd'], message: 'قبل تاريخ البداية' });
    }
    if (v.payType === 'daily' && !(/^\d+(\.5)?$/.test(v.days) && Number(v.days) > 0)) {
      ctx.addIssue({ code: 'custom', path: ['days'], message: 'اكتب عدد الأيام' });
    }
  })
  .transform((v) => {
    const start = v.payType === 'monthly' ? dayjs(`${v.month}-01`).format('YYYY-MM-DD') : v.periodStart;
    const end = v.payType === 'monthly' ? dayjs(`${v.month}-01`).endOf('month').format('YYYY-MM-DD') : v.periodEnd;
    return {
      employeeId: Number(v.employeeId),
      periodStart: start,
      periodEnd: end,
      days: v.payType === 'daily' ? Number(v.days) : null,
      baseAmount: v.baseAmount,
      lines: v.lines,
      advanceDeduction: v.advanceDeduction,
      accountId: v.accountId,
      date: v.date,
      note: v.note,
    };
  });
export type PayslipFormValues = z.input<typeof payslipSchema>;

export const todayIso = () => dayjs().format('YYYY-MM-DD');
