/**
 * Form schemas for the customers feature.
 * Numeric inputs are kept as strings inside the form (so the user can type freely)
 * and converted to numbers by the schema output.
 */
import { z } from 'zod';
import dayjs from 'dayjs';

const EGYPT_MOBILE = /^01[0125]\d{8}$/;
const MONEY = /^\d+(\.\d{1,2})?$/;

const toDigits = (v: string) => v.replace(/[\s-]/g, '');
const emptyToNull = (v: string) => (v.trim() === '' ? null : v.trim());

const requiredPhone = z
  .string()
  .transform(toDigits)
  .refine((v) => v.length > 0, 'رقم الموبايل مطلوب')
  .refine((v) => v.length === 0 || EGYPT_MOBILE.test(v), 'رقم موبايل مصري غير صحيح (11 رقم يبدأ بـ 01)');

const optionalPhone = z
  .string()
  .transform(toDigits)
  .refine((v) => v === '' || EGYPT_MOBILE.test(v), 'رقم موبايل مصري غير صحيح')
  .transform((v) => (v === '' ? null : v));

/** Empty string = not set. */
const optionalMoney = z
  .string()
  .trim()
  .refine((v) => v === '' || MONEY.test(v), 'اكتب رقم صحيح')
  .transform((v) => (v === '' ? null : Number(v)));

const requiredMoney = z
  .string()
  .trim()
  .refine((v) => v !== '', 'المبلغ مطلوب')
  .refine((v) => v === '' || MONEY.test(v), 'اكتب رقم صحيح (بحد أقصى رقمين بعد العلامة)')
  .transform(Number)
  .refine((v) => v > 0, 'المبلغ لازم يكون أكبر من صفر');

const businessDate = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && dayjs(v).isValid(), 'التاريخ غير صحيح')
  .refine((v) => !dayjs(v).isAfter(dayjs(), 'day'), 'ما ينفعش تاريخ في المستقبل');

// ---------------------------------------------------------------------------- customer

const customerBase = z
  .object({
    name: z.string().trim().min(2, 'الاسم مطلوب (حرفين على الأقل)').max(120, 'الاسم طويل جداً'),
    phone: requiredPhone,
    phone2: optionalPhone,
    type: z.enum(['individual', 'company']),
    taxNumber: z
      .string()
      .transform(toDigits)
      .refine((v) => v === '' || /^\d{9}$/.test(v), 'الرقم الضريبي 9 أرقام')
      .transform((v) => (v === '' ? null : `${v.slice(0, 3)}-${v.slice(3, 6)}-${v.slice(6)}`)),
    address: z.string().max(250).transform(emptyToNull),
    notes: z.string().max(500).transform(emptyToNull),
    creditLimit: optionalMoney,
  })
  .refine((v) => !v.phone2 || v.phone2 !== v.phone, {
    path: ['phone2'],
    message: 'نفس الرقم الأساسي',
  });

export const customerSchema = customerBase;

export const createCustomerSchema = customerBase.and(
  z.object({
    openingBalance: optionalMoney.transform((v) => v ?? 0),
    openingBalanceDirection: z.enum(['owes', 'credit']),
  }),
);

export type CustomerFormValues = z.input<typeof createCustomerSchema>;

export const emptyCustomerForm: CustomerFormValues = {
  name: '',
  phone: '',
  phone2: '',
  type: 'individual',
  taxNumber: '',
  address: '',
  notes: '',
  creditLimit: '',
  openingBalance: '',
  openingBalanceDirection: 'owes',
};

// ---------------------------------------------------------------------------- payment

export const paymentSchema = z.object({
  amount: requiredMoney,
  accountId: z.string().min(1, 'اختار الخزنة').transform(Number),
  orderId: z.string().transform((v) => (v === '' ? null : Number(v))),
  paidAt: businessDate,
  reference: z.string().max(100).transform(emptyToNull),
  notes: z.string().max(250).transform(emptyToNull),
});

export type PaymentFormValues = z.input<typeof paymentSchema>;

// ---------------------------------------------------------------------------- adjustment

export const adjustmentSchema = z.object({
  direction: z.enum(['decrease', 'increase']),
  amount: requiredMoney,
  date: businessDate,
  reason: z.string().trim().min(3, 'اكتب سبب التسوية').max(250),
});

export type AdjustmentFormValues = z.input<typeof adjustmentSchema>;

export const todayIso = () => dayjs().format('YYYY-MM-DD');
