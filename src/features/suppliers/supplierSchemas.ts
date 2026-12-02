import { z } from 'zod';
import dayjs from 'dayjs';

/** Egyptian mobile (01xxxxxxxxx) or landline with area code (02xxxxxxxx, 03xxxxxxx…). */
const EGYPT_PHONE = /^(01[0125]\d{8}|0[2-9]\d{7,8})$/;
const MONEY = /^\d+(\.\d{1,2})?$/;
const QTY = /^\d+(\.\d{1,3})?$/;

const toDigits = (v: string) => v.replace(/[\s-]/g, '');
const emptyToNull = (v: string) => (v.trim() === '' ? null : v.trim());

const phone = z
  .string()
  .transform(toDigits)
  .refine((v) => v.length > 0, 'رقم التليفون مطلوب')
  .refine((v) => v.length === 0 || EGYPT_PHONE.test(v), 'رقم غير صحيح (موبايل 11 رقم أو أرضي بكود المحافظة)');

const optionalPhone = z
  .string()
  .transform(toDigits)
  .refine((v) => v === '' || EGYPT_PHONE.test(v), 'رقم غير صحيح')
  .transform((v) => (v === '' ? null : v));

const optionalMoney = z
  .string()
  .trim()
  .refine((v) => v === '' || MONEY.test(v), 'اكتب رقم صحيح')
  .transform((v) => (v === '' ? 0 : Number(v)));

const requiredMoney = z
  .string()
  .trim()
  .refine((v) => MONEY.test(v) && Number(v) > 0, 'اكتب مبلغ أكبر من صفر')
  .transform(Number);

const priceMoney = z
  .string()
  .trim()
  .refine((v) => MONEY.test(v), 'اكتب السعر')
  .transform(Number);

const positiveQty = z
  .string()
  .trim()
  .refine((v) => QTY.test(v) && Number(v) > 0, 'اكتب الكمية')
  .transform(Number);

export const businessDate = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && dayjs(v).isValid(), 'التاريخ غير صحيح')
  .refine((v) => !dayjs(v).isAfter(dayjs(), 'day'), 'ما ينفعش تاريخ في المستقبل');

const optionalText = (max: number) => z.string().max(max).transform(emptyToNull);

// ---------------------------------------------------------------------------- supplier

export const supplierSchema = z
  .object({
    name: z.string().trim().min(2, 'الاسم مطلوب').max(120),
    phone,
    phone2: optionalPhone,
    address: optionalText(250),
    notes: optionalText(500),
    openingBalance: optionalMoney,
    openingBalanceDirection: z.enum(['owes', 'credit']),
  })
  .refine((v) => !v.phone2 || v.phone2 !== v.phone, { path: ['phone2'], message: 'نفس الرقم الأساسي' });
export type SupplierFormValues = z.input<typeof supplierSchema>;

export const emptySupplierForm: SupplierFormValues = {
  name: '',
  phone: '',
  phone2: '',
  address: '',
  notes: '',
  openingBalance: '',
  openingBalanceDirection: 'owes',
};

// ---------------------------------------------------------------------------- payment

export const supplierPaymentSchema = z.object({
  amount: requiredMoney,
  accountId: z.string().min(1, 'اختار الخزنة').transform(Number),
  purchaseId: z.string().transform((v) => (v === '' ? null : Number(v))),
  date: businessDate,
  reference: optionalText(100),
  notes: optionalText(250),
});
export type SupplierPaymentFormValues = z.input<typeof supplierPaymentSchema>;

// ---------------------------------------------------------------------------- purchase

const purchaseLine = z
  .object({
    itemId: z.string().min(1, 'اختار الصنف'),
    trackingMode: z.enum(['quantity', 'roll']),
    quantity: positiveQty,
    unitId: z.string(),
    rollLength: z.string(),
    unitPrice: priceMoney,
  })
  .superRefine((l, ctx) => {
    if (l.trackingMode === 'quantity' && !l.unitId) ctx.addIssue({ code: 'custom', path: ['unitId'], message: 'اختار الوحدة' });
    if (l.trackingMode === 'roll') {
      if (!Number.isInteger(l.quantity)) ctx.addIssue({ code: 'custom', path: ['quantity'], message: 'عدد صحيح' });
      if (!(QTY.test(l.rollLength) && Number(l.rollLength) > 0)) ctx.addIssue({ code: 'custom', path: ['rollLength'], message: 'اكتب الطول' });
    }
  })
  .transform((l) => ({
    itemId: Number(l.itemId),
    quantity: l.quantity,
    unitId: l.trackingMode === 'quantity' ? Number(l.unitId) : null,
    rollLength: l.trackingMode === 'roll' ? Number(l.rollLength) : null,
    unitPrice: l.unitPrice,
  }));

export const purchaseSchema = z
  .object({
    supplierId: z.string().min(1, 'اختار المورد').transform(Number),
    supplierInvoiceNo: optionalText(50),
    date: businessDate,
    lines: z.array(purchaseLine).min(1, 'ضيف صنف واحد على الأقل'),
    discount: optionalMoney,
    paidNow: optionalMoney,
    accountId: z.string(),
    notes: optionalText(500),
  })
  .superRefine((v, ctx) => {
    const ids = v.lines.map((l) => l.itemId);
    ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i) ctx.addIssue({ code: 'custom', path: ['lines', i, 'itemId'], message: 'الصنف متكرر' });
    });
    if (v.paidNow > 0 && !v.accountId) ctx.addIssue({ code: 'custom', path: ['accountId'], message: 'اختار الخزنة' });
  })
  .transform((v) => ({ ...v, accountId: v.accountId ? Number(v.accountId) : null }));
export type PurchaseFormValues = z.input<typeof purchaseSchema>;

// ---------------------------------------------------------------------------- return

const returnLine = z
  .object({
    itemId: z.string().min(1, 'اختار الصنف'),
    trackingMode: z.enum(['quantity', 'roll']),
    quantity: z.string(),
    unitId: z.string(),
    rollId: z.string(),
    length: z.string(),
    unitPrice: priceMoney,
  })
  .superRefine((l, ctx) => {
    if (l.trackingMode === 'quantity') {
      if (!(QTY.test(l.quantity) && Number(l.quantity) > 0)) ctx.addIssue({ code: 'custom', path: ['quantity'], message: 'اكتب الكمية' });
      if (!l.unitId) ctx.addIssue({ code: 'custom', path: ['unitId'], message: 'اختار الوحدة' });
    } else {
      if (!l.rollId) ctx.addIssue({ code: 'custom', path: ['rollId'], message: 'اختار الرول' });
      if (!(QTY.test(l.length) && Number(l.length) > 0)) ctx.addIssue({ code: 'custom', path: ['length'], message: 'اكتب الطول' });
    }
  })
  .transform((l) => ({
    itemId: Number(l.itemId),
    quantity: l.trackingMode === 'quantity' ? Number(l.quantity) : 0,
    unitId: l.trackingMode === 'quantity' ? Number(l.unitId) : null,
    rollId: l.trackingMode === 'roll' ? Number(l.rollId) : null,
    length: l.trackingMode === 'roll' ? Number(l.length) : null,
    unitPrice: l.unitPrice,
  }));

export const purchaseReturnSchema = z.object({
  purchaseId: z.string().transform((v) => (v === '' ? null : Number(v))),
  date: businessDate,
  reason: z.string().trim().min(3, 'اكتب سبب المرتجع').max(250),
  lines: z.array(returnLine).min(1, 'ضيف صنف واحد على الأقل'),
});
export type PurchaseReturnFormValues = z.input<typeof purchaseReturnSchema>;

export const todayIso = () => dayjs().format('YYYY-MM-DD');
