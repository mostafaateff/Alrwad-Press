/**
 * Production orders mock. Every material issue/return goes through inventory movements,
 * so item cards and stock always reflect the shop floor.
 *
 * Agreed rules:
 * - materials are issued (deducted) the moment the order is saved
 * - on completion: used more → extra issue; used less → return to stock
 * - cancelling returns everything that was issued
 */
import dayjs from 'dayjs';
import type {
  CompleteInput,
  FinishingOperation,
  Machine,
  MaterialInput,
  ProductionMaterial,
  ProductionOrder,
  ProductionOrderInput,
  ProductionSettings,
  ProductionStatus,
  ProductionType,
} from '../../types/production';
import { PRODUCTION_FLOW } from '../../types/production';
import { CURRENT_USER, nextId, orders as customerOrders } from './db';
import * as inv from './inventoryDb';

export class ProductionError extends Error {
  fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

// ---------------------------------------------------------------------------- settings

export const settings: ProductionSettings = { nextNumber: 10258, numberWidth: 6 };

export type MachineRecord = Omit<Machine, 'usageCount'>;
export type OperationRecord = Omit<FinishingOperation, 'usageCount'>;

export const machines: MachineRecord[] = [
  { id: 1, name: 'GTO 46', type: 'offset', isActive: true },
  { id: 2, name: 'GTO 52', type: 'offset', isActive: true },
  { id: 3, name: 'TOK', type: 'offset', isActive: true },
  { id: 4, name: 'ماكينة البانر', type: 'banner', isActive: true },
  { id: 5, name: 'ماكينة التصوير', type: 'photocopy', isActive: true },
];

let opSeq = 1;
const op = (type: ProductionType, name: string): OperationRecord => ({ id: opSeq++, name, type, isActive: true });
export const operations: OperationRecord[] = [
  ...['قص', 'ريجا', 'تكسير', 'نمرة (ترقيم)', 'شرشرة', 'يو في', 'سلوفان', 'لزق', 'تقفيل', 'تجليد'].map((n) => op('offset', n)),
  ...['عيون', 'لحام', 'برواز / استاند', 'تركيب'].map((n) => op('banner', n)),
  ...['تدبيس', 'تجليد سلك', 'تجليد حراري'].map((n) => op('photocopy', n)),
];

// ---------------------------------------------------------------------------- orders

export type OrderRecord = Omit<ProductionOrder, 'machineName' | 'orderNumber'>;
export const orders: OrderRecord[] = [];

export const formatNumber = (n: number) => String(n).padStart(settings.numberWidth, '0');

export const machineUsage = (id: number) => orders.filter((o) => o.machineId === id).length;
export const operationUsage = (id: number) => orders.filter((o) => o.operations.some((x) => x.operationId === id)).length;

export const toOrder = (o: OrderRecord): ProductionOrder => ({
  ...o,
  machineName: machines.find((m) => m.id === o.machineId)?.name ?? null,
  orderNumber: customerOrders.find((x) => x.id === o.orderId)?.orderNumber ?? null,
});

// ---------------------------------------------------------------------------- material helpers

/** Validates one material line and returns it priced in base units (no stock written yet). */
const issue = (input: MaterialInput, extra: boolean, index: number): ProductionMaterial => {
  const item = inv.items.find((i) => i.id === input.itemId && i.isActive);
  if (!item) throw new ProductionError(`خامة ${index + 1}: اختار الصنف`);
  const view = inv.toItem(item);
  const baseUnit = view.baseUnitName;

  if (view.trackingMode === 'roll') {
    const roll = inv.rolls.find((r) => r.id === input.rollId && r.itemId === item.id && r.status === 'open');
    if (!roll) throw new ProductionError(`خامة ${index + 1}: اختار رول مفتوح`);
    if (!(input.quantity > 0)) throw new ProductionError(`خامة ${index + 1}: اكتب الطول`);
    if (input.quantity > roll.remaining + 0.0001) throw new ProductionError(`خامة ${index + 1}: رول ${roll.code} فاضل فيه ${roll.remaining} ${baseUnit} بس`);
    return {
      id: 0, itemId: item.id, itemName: view.name, trackingMode: 'roll', quantity: input.quantity, unitName: baseUnit,
      baseQuantity: inv.round(input.quantity), baseUnitName: baseUnit, rollId: roll.id, rollCode: roll.code, actualUsed: null, wasted: null, extra,
    };
  }
  const factor = input.unitId === view.baseUnitId ? 1 : view.conversions.find((c) => c.unitId === input.unitId)?.factor;
  if (!factor) throw new ProductionError(`خامة ${index + 1}: اختار الوحدة`);
  if (!(input.quantity > 0)) throw new ProductionError(`خامة ${index + 1}: اكتب الكمية`);
  return {
    id: 0, itemId: item.id, itemName: view.name, trackingMode: 'quantity', quantity: input.quantity, unitName: inv.unitName(input.unitId!),
    baseQuantity: inv.round(input.quantity * factor), baseUnitName: baseUnit, rollId: null, rollCode: null, actualUsed: null, wasted: null, extra,
  };
};

/** Writes the stock movement for a prepared material line (already validated). */
const postIssue = (order: Pick<OrderRecord, 'number' | 'jobName' | 'date'>, m: ProductionMaterial, note: string) => {
  if (m.rollId) {
    const roll = inv.rolls.find((r) => r.id === m.rollId)!;
    roll.remaining = inv.round(roll.remaining - m.baseQuantity);
    if (roll.remaining <= 0) {
      roll.remaining = 0;
      roll.status = 'closed';
      roll.closedAt = order.date;
    }
  }
  inv.addMovement({
    itemId: m.itemId, rollId: m.rollId, type: 'production', quantity: -m.baseQuantity,
    enteredQuantity: m.quantity, enteredUnitName: m.unitName,
    date: order.date, note: `${note}: ${order.jobName}`, reference: `أمر ${order.number}`,
  });
};

const postReturn = (order: Pick<OrderRecord, 'number' | 'jobName'>, m: ProductionMaterial, qty: number, note: string, date: string) => {
  if (qty <= 0) return;
  if (m.rollId) {
    const roll = inv.rolls.find((r) => r.id === m.rollId)!;
    roll.remaining = inv.round(roll.remaining + qty);
    if (roll.status === 'closed') {
      roll.status = 'open';
      roll.closedAt = null;
    }
  }
  inv.addMovement({
    itemId: m.itemId, rollId: m.rollId, type: 'return', quantity: qty,
    enteredQuantity: qty, enteredUnitName: m.baseUnitName,
    date, note: `${note}: ${order.jobName}`, reference: `أمر ${order.number}`,
  });
};

/** Roll lines in one request may share a roll — make sure their sum fits. */
const assertRollCapacity = (lines: ProductionMaterial[]) => {
  const byRoll = new Map<number, number>();
  lines.filter((l) => l.rollId).forEach((l) => byRoll.set(l.rollId!, (byRoll.get(l.rollId!) ?? 0) + l.baseQuantity));
  byRoll.forEach((total, rollId) => {
    const roll = inv.rolls.find((r) => r.id === rollId)!;
    if (total > roll.remaining + 0.0001) throw new ProductionError(`رول ${roll.code} فاضل فيه ${roll.remaining} بس`);
  });
};

// ---------------------------------------------------------------------------- writes

export const createOrder = (input: ProductionOrderInput, createdBy = CURRENT_USER): OrderRecord => {
  if (input.jobName.trim().length < 2) throw new ProductionError('اكتب اسم العمل', { jobName: 'اكتب اسم العمل' });
  if (input.specs.type !== input.type) throw new ProductionError('نوع الأمر غير متطابق');
  if (input.orderId && !customerOrders.some((o) => o.id === input.orderId && o.status !== 'cancelled')) {
    throw new ProductionError('الأوردر المربوط غير موجود أو ملغي');
  }
  if (input.machineId) {
    const m = machines.find((x) => x.id === input.machineId && x.isActive && x.type === input.type);
    if (!m) throw new ProductionError('اختار الماكينة', { machineId: 'اختار الماكينة' });
  }
  if (!input.materials.length) throw new ProductionError('ضيف الخامة اللي هتتصرف من المخزن');
  input.operations.forEach((o) => {
    if (!operations.some((x) => x.id === o.operationId && x.isActive)) throw new ProductionError('عملية تشطيب غير موجودة');
  });

  const number = formatNumber(settings.nextNumber);
  const header = { number, jobName: input.jobName.trim(), date: input.date };
  const prepared = input.materials.map((m, i) => issue(m, false, i));
  assertRollCapacity(prepared);

  const rec: OrderRecord = {
    id: nextId(orders),
    number,
    type: input.type,
    jobName: header.jobName,
    customerName: input.customerName,
    orderId: input.orderId ?? null,
    date: input.date,
    machineId: input.machineId,
    status: 'new',
    specs: input.specs,
    materials: prepared.map((m, i) => ({ ...m, id: i + 1 })),
    operations: input.operations.map((o) => ({ ...o, name: operations.find((x) => x.id === o.operationId)!.name })),
    finalNote: input.finalNote,
    notes: input.notes,
    history: [{ status: 'new', at: new Date().toISOString(), by: createdBy }],
    createdBy,
    createdAt: new Date().toISOString(),
  };
  rec.materials.forEach((m) => postIssue(header, m, 'صرف تشغيل'));
  orders.push(rec);
  settings.nextNumber += 1;
  return rec;
};

const requireOpen = (id: number) => {
  const o = orders.find((x) => x.id === id);
  if (!o) throw new ProductionError('الأمر غير موجود');
  if (o.status === 'done' || o.status === 'cancelled') throw new ProductionError('الأمر مقفول');
  return o;
};

/** Move forward (or one step back to fix a mistake). Completion has its own endpoint. */
export const setStatus = (id: number, status: ProductionStatus) => {
  const o = requireOpen(id);
  if (status === 'done' || status === 'cancelled') throw new ProductionError('استخدم إنهاء الأمر أو إلغاءه');
  const from = PRODUCTION_FLOW.indexOf(o.status);
  const to = PRODUCTION_FLOW.indexOf(status);
  if (Math.abs(to - from) !== 1) throw new ProductionError('الحالة لازم تتنقل خطوة واحدة');
  o.status = status;
  o.history.push({ status, at: new Date().toISOString(), by: CURRENT_USER });
};

export const addMaterial = (id: number, input: MaterialInput) => {
  const o = requireOpen(id);
  const m = issue(input, true, 0);
  assertRollCapacity([m]);
  const line = { ...m, id: nextId(o.materials) };
  postIssue({ ...o, date: dayjs().format('YYYY-MM-DD') }, line, 'صرف إضافي');
  o.materials.push(line);
};

export const completeOrder = ({ orderId, lines, note }: CompleteInput) => {
  const o = requireOpen(orderId);
  const today = dayjs().format('YYYY-MM-DD');
  // Validate all lines before touching stock.
  const plan = o.materials.map((m) => {
    const l = lines.find((x) => x.materialId === m.id);
    if (!l) throw new ProductionError(`اكتب المستخدم فعلاً من ${m.itemName}`);
    if (!(l.actualUsed >= 0) || !(l.wasted >= 0) || l.wasted > l.actualUsed) {
      throw new ProductionError(`${m.itemName}: الهالك لازم يكون جزء من المستخدم`);
    }
    const diff = inv.round(l.actualUsed - m.baseQuantity);
    if (diff > 0 && m.rollId) {
      const roll = inv.rolls.find((r) => r.id === m.rollId)!;
      if (diff > roll.remaining + 0.0001) throw new ProductionError(`رول ${roll.code} فاضل فيه ${roll.remaining} بس — سجّل الزيادة كخامة إضافية من رول تاني`);
    }
    return { m, l, diff };
  });
  plan.forEach(({ m, l, diff }) => {
    if (diff > 0) {
      postIssue({ ...o, date: today }, { ...m, baseQuantity: diff, quantity: diff, unitName: m.baseUnitName }, 'زيادة عن المصروف');
    } else if (diff < 0) {
      postReturn(o, m, -diff, 'مرتجع تشغيل (فاض)', today);
    }
    m.actualUsed = l.actualUsed;
    m.wasted = l.wasted;
  });
  o.status = 'done';
  if (note) o.notes = o.notes ? `${o.notes}\n${note}` : note;
  o.history.push({ status: 'done', at: new Date().toISOString(), by: CURRENT_USER });
};

export const cancelOrder = (id: number, reason: string) => {
  const o = requireOpen(id);
  if (reason.trim().length < 3) throw new ProductionError('اكتب سبب الإلغاء', { reason: 'اكتب سبب الإلغاء' });
  const today = dayjs().format('YYYY-MM-DD');
  o.materials.forEach((m) => postReturn(o, m, m.baseQuantity, 'إلغاء أمر تشغيل', today));
  o.status = 'cancelled';
  o.notes = `${o.notes ? `${o.notes}\n` : ''}سبب الإلغاء: ${reason.trim()}`;
  o.history.push({ status: 'cancelled', at: new Date().toISOString(), by: CURRENT_USER });
};

// ---------------------------------------------------------------------------- seed

const day = (n: number) => dayjs().subtract(n, 'day').format('YYYY-MM-DD');
const seed = (input: ProductionOrderInput, status: ProductionStatus) => {
  const o = createOrder(input);
  const steps = PRODUCTION_FLOW.slice(1, PRODUCTION_FLOW.indexOf(status === 'done' ? 'finishing' : status) + 1);
  steps.forEach((s) => setStatus(o.id, s));
  if (status === 'done') completeOrder({ orderId: o.id, lines: o.materials.map((m) => ({ materialId: m.id, actualUsed: m.baseQuantity, wasted: 0 })), note: null });
};

seed({
  type: 'offset', jobName: 'شهادة تقدير رياضيات — أ. محمد السيد', customerName: 'مدرسة المستقبل الخاصة', orderId: 1250, date: day(2), machineId: 2,
  specs: { type: 'offset', offset: { colors: '4 لون', sides: 'one', printWidth: 35, printHeight: 24, quantity: 500, cutWidth: 35, cutHeight: 25, perSheet: 8, plates: 'new', platesNote: '4 لون' } },
  materials: [{ itemId: 3, quantity: 65, unitId: 1, rollId: null }],
  operations: [{ operationId: 1, note: '35×24' }], finalNote: '500 شهادة', notes: null,
}, 'printing');
seed({
  type: 'offset', jobName: 'فلاير مطعم بيت الكرم', customerName: 'مطعم بيت الكرم', orderId: 1248, date: day(1), machineId: 1,
  specs: { type: 'offset', offset: { colors: '4 لون', sides: 'two', printWidth: 21, printHeight: 15, quantity: 2000, cutWidth: 21, cutHeight: 15, perSheet: 16, plates: 'new', platesNote: null } },
  materials: [{ itemId: 5, quantity: 140, unitId: 1, rollId: null }],
  operations: [{ operationId: 1, note: null }], finalNote: null, notes: null,
}, 'new');
seed({
  type: 'banner', jobName: 'بانر واجهة معرض الفرسان', customerName: 'معرض الفرسان للسيارات', date: day(3), machineId: 4,
  specs: { type: 'banner', banner: { pieceWidth: 1.5, pieceLength: 2, pieces: 2 } },
  materials: [{ itemId: 10, quantity: 4.5, unitId: null, rollId: 5 }],
  operations: [{ operationId: opIdByName('banner', 'عيون'), note: 'كل 50 سم' }], finalNote: null, notes: null,
}, 'finishing');

function opIdByName(type: ProductionType, name: string) {
  return operations.find((o) => o.type === type && o.name === name)!.id;
}
