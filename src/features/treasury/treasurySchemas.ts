import { z } from 'zod';
import dayjs from 'dayjs';

const MONEY = /^\d+(\.\d{1,2})?$/;

const amount = z
  .string()
  .trim()
  .refine((v) => MONEY.test(v) && Number(v) > 0, 'اكتب مبلغ أكبر من صفر')
  .transform(Number);

const optionalMoney = z
  .string()
  .trim()
  .refine((v) => v === '' || MONEY.test(v), 'اكتب رقم صحيح')
  .transform((v) => (v === '' ? 0 : Number(v)));

const id = (msg: string) => z.string().min(1, msg).transform(Number);

const date = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && dayjs(v).isValid(), 'التاريخ غير صحيح')
  .refine((v) => !dayjs(v).isAfter(dayjs(), 'day'), 'ما ينفعش تاريخ في المستقبل');

const optionalText = (max: number) => z.string().trim().max(max).transform((v) => (v === '' ? null : v));

export const cashEntrySchema = z.object({
  accountId: id('اختار الخزنة'),
  categoryId: id('اختار البند'),
  amount,
  date,
  description: optionalText(250),
});
export type CashEntryFormValues = z.input<typeof cashEntrySchema>;

export const transferSchema = z
  .object({
    fromAccountId: id('اختار الخزنة'),
    toAccountId: id('اختار الخزنة'),
    amount,
    fee: optionalMoney,
    date,
    note: optionalText(250),
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, { path: ['toAccountId'], message: 'اختار خزنة مختلفة' });
export type TransferFormValues = z.input<typeof transferSchema>;

export const closingSchema = z.object({
  accountId: id('اختار الخزنة'),
  date,
  actualBalance: z
    .string()
    .trim()
    .refine((v) => MONEY.test(v), 'اكتب المبلغ اللي عدّيته')
    .transform(Number),
  note: optionalText(250),
});
export type ClosingFormValues = z.input<typeof closingSchema>;

export const resolveSchema = z.object({
  resolution: z.enum(['found', 'written_off']),
  note: z.string().trim().min(3, 'اكتب السبب').max(250),
});
export type ResolveFormValues = z.input<typeof resolveSchema>;

export const accountSchema = z.object({
  name: z.string().trim().min(2, 'اكتب اسم الخزنة').max(60),
  type: z.enum(['cash', 'wallet', 'bank']),
  openingBalance: optionalMoney,
});
export type AccountFormValues = z.input<typeof accountSchema>;

export const todayIso = () => dayjs().format('YYYY-MM-DD');
