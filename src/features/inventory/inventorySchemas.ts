import { z } from 'zod';
import dayjs from 'dayjs';

const NUM = /^\d+(\.\d+)?$/;

const positiveNumber = (msg = 'اكتب رقم أكبر من صفر') =>
  z
    .string()
    .trim()
    .refine((v) => NUM.test(v) && Number(v) > 0, msg)
    .transform(Number);

const optionalNonNegative = z
  .string()
  .trim()
  .refine((v) => v === '' || NUM.test(v), 'اكتب رقم صحيح')
  .transform((v) => (v === '' ? null : Number(v)));

const requiredId = (msg: string) => z.string().min(1, msg).transform(Number);

export const businessDate = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && dayjs(v).isValid(), 'التاريخ غير صحيح')
  .refine((v) => !dayjs(v).isAfter(dayjs(), 'day'), 'ما ينفعش تاريخ في المستقبل');

const conversionsSchema = z
  .array(z.object({ unitId: requiredId('اختار الوحدة'), factor: positiveNumber('المعامل لازم يكون أكبر من صفر') }))
  .superRefine((rows, ctx) => {
    const seen = new Set<number>();
    rows.forEach((r, i) => {
      if (seen.has(r.unitId)) ctx.addIssue({ code: 'custom', path: [i, 'unitId'], message: 'الوحدة متكررة' });
      seen.add(r.unitId);
    });
  });

// ---------------------------------------------------------------------------- settings

export const unitSchema = z.object({
  name: z.string().trim().min(1, 'اسم الوحدة مطلوب').max(30),
  decimals: z.string().transform(Number),
});
export type UnitFormValues = z.input<typeof unitSchema>;

export const categorySchema = z
  .object({
    name: z.string().trim().min(2, 'اسم التصنيف مطلوب').max(60),
    trackingMode: z.enum(['quantity', 'roll']),
    baseUnitId: requiredId('اختار الوحدة الأساسية'),
    defaultConversions: conversionsSchema,
  })
  .superRefine((v, ctx) => {
    v.defaultConversions.forEach((c, i) => {
      if (c.unitId === v.baseUnitId) {
        ctx.addIssue({ code: 'custom', path: ['defaultConversions', i, 'unitId'], message: 'دي الوحدة الأساسية' });
      }
    });
  });
export type CategoryFormValues = z.input<typeof categorySchema>;

export const attributeSchema = z
  .object({
    name: z.string().trim().min(1, 'اسم الخاصية مطلوب').max(40),
    kind: z.enum(['list', 'measure', 'size']),
    unitLabel: z.string().trim().max(15),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'measure' && !v.unitLabel) {
      ctx.addIssue({ code: 'custom', path: ['unitLabel'], message: 'اكتب الوحدة (جرام، سم…)' });
    }
  })
  .transform((v) => ({
    ...v,
    unitLabel: v.kind === 'measure' ? v.unitLabel : v.kind === 'size' ? 'سم' : null,
  }));
export type AttributeFormValues = z.input<typeof attributeSchema>;

// ---------------------------------------------------------------------------- items

export const itemSchema = z.object({
  categoryId: requiredId('اختار التصنيف'),
  /** attributeId → optionId (string) */
  selections: z.record(z.string(), z.string()),
  conversions: conversionsSchema,
  minStock: optionalNonNegative,
  openingQuantity: optionalNonNegative,
  openingUnitId: z.string(),
  rollCount: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d+$/.test(v), 'عدد صحيح')
    .transform((v) => (v === '' ? 0 : Number(v))),
  rollLength: optionalNonNegative,
});
export type ItemFormValues = z.input<typeof itemSchema>;

export const editItemSchema = z.object({
  conversions: conversionsSchema,
  minStock: optionalNonNegative,
});
export type EditItemFormValues = z.input<typeof editItemSchema>;

// ---------------------------------------------------------------------------- movements

export const quantityMovementSchema = z.object({
  type: z.enum(['in', 'out', 'stocktake', 'waste']),
  quantity: z
    .string()
    .trim()
    .refine((v) => NUM.test(v), 'اكتب الكمية')
    .transform(Number),
  unitId: requiredId('اختار الوحدة'),
  date: businessDate,
  note: z.string().trim().max(250).transform((v) => (v === '' ? null : v)),
});
export type QuantityMovementFormValues = z.input<typeof quantityMovementSchema>;

export const addRollsSchema = z.object({
  count: z.string().trim().refine((v) => /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 100, 'من 1 لـ 100').transform(Number),
  length: positiveNumber('اكتب طول الرول'),
  date: businessDate,
  note: z.string().trim().max(250).transform((v) => (v === '' ? null : v)),
});
export type AddRollsFormValues = z.input<typeof addRollsSchema>;

export const issueRollsSchema = z.object({
  type: z.enum(['out', 'waste']),
  lines: z
    .array(z.object({ rollId: requiredId('اختار الرول'), length: positiveNumber('اكتب الطول') }))
    .min(1, 'اختار رول واحد على الأقل')
    .superRefine((rows, ctx) => {
      const seen = new Set<number>();
      rows.forEach((r, i) => {
        if (seen.has(r.rollId)) ctx.addIssue({ code: 'custom', path: [i, 'rollId'], message: 'الرول متكرر' });
        seen.add(r.rollId);
      });
    }),
  date: businessDate,
  note: z.string().trim().max(250).transform((v) => (v === '' ? null : v)),
});
export type IssueRollsFormValues = z.input<typeof issueRollsSchema>;

export const todayIso = () => dayjs().format('YYYY-MM-DD');
