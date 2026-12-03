import { z } from 'zod';
import dayjs from 'dayjs';
import type { ProductionOrderInput, ProductionSpecs } from '../../types/production';

const NUM = /^\d+(\.\d{1,3})?$/;
const num = (v: string) => (NUM.test(v.trim()) ? Number(v) : NaN);
const optNum = (v: string) => (v.trim() === '' ? null : num(v));
const textOrNull = (v: string) => (v.trim() === '' ? null : v.trim());

const material = z.object({
  itemId: z.string(),
  trackingMode: z.enum(['quantity', 'roll']),
  quantity: z.string(),
  unitId: z.string(),
  rollId: z.string(),
});

export const productionFormSchema = z
  .object({
    type: z.enum(['offset', 'banner', 'photocopy']),
    jobName: z.string().trim().min(2, 'اكتب اسم العمل').max(150),
    customerName: z.string().max(120),
    orderId: z.string(),
    date: z
      .string()
      .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && dayjs(v).isValid(), 'التاريخ غير صحيح')
      .refine((v) => !dayjs(v).isAfter(dayjs(), 'day'), 'ما ينفعش تاريخ في المستقبل'),
    machineId: z.string(),
    // offset
    colors: z.string(),
    sides: z.enum(['one', 'two']),
    printWidth: z.string(),
    printHeight: z.string(),
    quantity: z.string(),
    cutWidth: z.string(),
    cutHeight: z.string(),
    perSheet: z.string(),
    plates: z.enum(['new', 'old']),
    platesNote: z.string(),
    // banner
    pieceWidth: z.string(),
    pieceLength: z.string(),
    pieces: z.string(),
    // photocopy
    copies: z.string(),
    paperSize: z.string(),
    color: z.boolean(),
    materials: z.array(material),
    /** operationId → note; presence means checked */
    operations: z.record(z.string(), z.string()),
    finalNote: z.string().max(500),
    notes: z.string().max(500),
  })
  .superRefine((v, ctx) => {
    const req = (field: keyof typeof v, msg: string, int = false) => {
      const n = num(String(v[field]));
      if (!(n > 0) || (int && !Number.isInteger(n))) ctx.addIssue({ code: 'custom', path: [field], message: msg });
    };
    if (v.type === 'offset') {
      req('quantity', 'اكتب العدد المطلوب', true);
      if (!v.colors.trim()) ctx.addIssue({ code: 'custom', path: ['colors'], message: 'اكتب عدد الألوان' });
      (['printWidth', 'printHeight', 'cutWidth', 'cutHeight', 'perSheet'] as const).forEach((f) => {
        if (v[f].trim() && !(num(v[f]) > 0)) ctx.addIssue({ code: 'custom', path: [f], message: 'رقم غير صحيح' });
      });
    }
    if (v.type === 'banner') {
      req('pieceWidth', 'اكتب العرض');
      req('pieceLength', 'اكتب الطول');
      req('pieces', 'اكتب العدد', true);
    }
    if (v.type === 'photocopy') {
      req('copies', 'اكتب عدد النسخ', true);
      if (!v.paperSize.trim()) ctx.addIssue({ code: 'custom', path: ['paperSize'], message: 'اختار المقاس' });
    }
    if (v.materials.length === 0) ctx.addIssue({ code: 'custom', path: ['materials'], message: 'ضيف الخامة اللي هتتصرف من المخزن' });
    v.materials.forEach((m, i) => {
      if (!m.itemId) ctx.addIssue({ code: 'custom', path: ['materials', i, 'itemId'], message: 'اختار الصنف' });
      if (!(num(m.quantity) > 0)) ctx.addIssue({ code: 'custom', path: ['materials', i, 'quantity'], message: m.trackingMode === 'roll' ? 'اكتب الطول' : 'اكتب الكمية' });
      if (m.trackingMode === 'quantity' && !m.unitId) ctx.addIssue({ code: 'custom', path: ['materials', i, 'unitId'], message: 'اختار الوحدة' });
      if (m.trackingMode === 'roll' && !m.rollId) ctx.addIssue({ code: 'custom', path: ['materials', i, 'rollId'], message: 'اختار الرول' });
    });
  })
  .transform((v): ProductionOrderInput => {
    let specs: ProductionSpecs;
    if (v.type === 'offset') {
      specs = {
        type: 'offset',
        offset: {
          colors: v.colors.trim(),
          sides: v.sides,
          printWidth: optNum(v.printWidth),
          printHeight: optNum(v.printHeight),
          quantity: num(v.quantity),
          cutWidth: optNum(v.cutWidth),
          cutHeight: optNum(v.cutHeight),
          perSheet: optNum(v.perSheet),
          plates: v.plates,
          platesNote: textOrNull(v.platesNote),
        },
      };
    } else if (v.type === 'banner') {
      specs = { type: 'banner', banner: { pieceWidth: num(v.pieceWidth), pieceLength: num(v.pieceLength), pieces: num(v.pieces) } };
    } else {
      specs = { type: 'photocopy', photocopy: { copies: num(v.copies), size: v.paperSize.trim(), color: v.color, sides: v.sides } };
    }
    return {
      type: v.type,
      jobName: v.jobName.trim(),
      customerName: textOrNull(v.customerName),
      orderId: v.orderId ? Number(v.orderId) : null,
      date: v.date,
      machineId: v.machineId ? Number(v.machineId) : null,
      specs,
      materials: v.materials.map((m) => ({
        itemId: Number(m.itemId),
        quantity: num(m.quantity),
        unitId: m.trackingMode === 'quantity' ? Number(m.unitId) : null,
        rollId: m.trackingMode === 'roll' ? Number(m.rollId) : null,
      })),
      operations: Object.entries(v.operations).map(([id, note]) => ({ operationId: Number(id), note: textOrNull(note) })),
      finalNote: textOrNull(v.finalNote),
      notes: textOrNull(v.notes),
    };
  });

export type ProductionFormValues = z.input<typeof productionFormSchema>;

export const emptyMaterial = { itemId: '', trackingMode: 'quantity' as const, quantity: '', unitId: '', rollId: '' };

export const emptyProductionForm = (type: ProductionFormValues['type']): ProductionFormValues => ({
  type,
  jobName: '',
  customerName: '',
  orderId: '',
  date: dayjs().format('YYYY-MM-DD'),
  machineId: '',
  colors: '4 لون',
  sides: 'one',
  printWidth: '',
  printHeight: '',
  quantity: '',
  cutWidth: '',
  cutHeight: '',
  perSheet: '',
  plates: 'new',
  platesNote: '',
  pieceWidth: '',
  pieceLength: '',
  pieces: '1',
  copies: '',
  paperSize: 'A4',
  color: false,
  materials: [emptyMaterial],
  operations: {},
  finalNote: '',
  notes: '',
});
