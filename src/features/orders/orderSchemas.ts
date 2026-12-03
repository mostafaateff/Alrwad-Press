import { z } from 'zod';
import dayjs from 'dayjs';
import type { CreateOrderInput } from '../../types/orders';

const MONEY = /^\d+(\.\d{1,2})?$/;
const QTY = /^\d+(\.\d{1,3})?$/;
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && dayjs(v).isValid();

export const orderFormSchema = z
  .object({
    customerId: z.string().min(1, 'اختار العميل'),
    date: z
      .string()
      .refine(isDate, 'التاريخ غير صحيح')
      .refine((v) => !dayjs(v).isAfter(dayjs(), 'day'), 'ما ينفعش تاريخ في المستقبل'),
    dueDate: z.string(),
    lines: z
      .array(
        z.object({
          description: z.string().trim().min(2, 'اكتب وصف الشغلانة').max(300),
          department: z.enum(['offset', 'banner', 'photocopy']),
          quantity: z.string().trim().refine((v) => v === '' || (QTY.test(v) && Number(v) > 0), 'رقم غير صحيح'),
          amount: z.string().trim().refine((v) => MONEY.test(v) && Number(v) > 0, 'اكتب المبلغ'),
        }),
      )
      .min(1, 'ضيف بند واحد على الأقل'),
    discount: z.string().trim().refine((v) => v === '' || MONEY.test(v), 'رقم غير صحيح'),
    isTaxInvoice: z.boolean(),
    notes: z.string().max(500),
    depositAmount: z.string().trim().refine((v) => v === '' || MONEY.test(v), 'رقم غير صحيح'),
    depositAccountId: z.string(),
    depositReference: z.string().max(100),
  })
  .superRefine((v, ctx) => {
    if (v.dueDate && !isDate(v.dueDate)) ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'التاريخ غير صحيح' });
    if (v.dueDate && isDate(v.dueDate) && v.dueDate < v.date) ctx.addIssue({ code: 'custom', path: ['dueDate'], message: 'قبل تاريخ الأوردر' });
    if (Number(v.depositAmount) > 0 && !v.depositAccountId) ctx.addIssue({ code: 'custom', path: ['depositAccountId'], message: 'اختار الخزنة' });
  })
  .transform(
    (v): CreateOrderInput => ({
      customerId: Number(v.customerId),
      date: v.date,
      dueDate: v.dueDate || null,
      lines: v.lines.map((l) => ({
        description: l.description.trim(),
        department: l.department,
        quantity: l.quantity ? Number(l.quantity) : null,
        amount: Number(l.amount),
      })),
      discount: v.discount ? Number(v.discount) : 0,
      isTaxInvoice: v.isTaxInvoice,
      notes: v.notes.trim() || null,
      deposit:
        Number(v.depositAmount) > 0
          ? { amount: Number(v.depositAmount), accountId: Number(v.depositAccountId), reference: v.depositReference.trim() || null }
          : null,
    }),
  );

export type OrderFormValues = z.input<typeof orderFormSchema>;

export const emptyLine = { description: '', department: 'offset' as const, quantity: '', amount: '' };

export const emptyOrderForm = (customerId = ''): OrderFormValues => ({
  customerId,
  date: dayjs().format('YYYY-MM-DD'),
  dueDate: '',
  lines: [emptyLine],
  discount: '',
  isTaxInvoice: false,
  notes: '',
  depositAmount: '',
  depositAccountId: '1',
  depositReference: '',
});
