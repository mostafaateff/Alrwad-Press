/**
 * Suppliers, purchases, supplier payments and purchase returns (mock).
 * Business rules live here so the seed and the API go through the same code path —
 * the Laravel services will mirror these functions inside DB transactions.
 */
import dayjs from 'dayjs';
import type {
  Purchase,
  PurchaseInput,
  PurchaseLine,
  PurchaseReturnInput,
  Supplier,
  SupplierLedgerEntry,
  SupplierPaymentInput,
} from '../../types/suppliers';
import { accounts, CURRENT_USER, nextId } from './db';
import * as inv from './inventoryDb';
import { addCashMovement } from './treasuryDb';

export class ValidationError extends Error {
  fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------- records

export type SupplierRecord = Omit<Supplier, 'balance' | 'purchasesCount' | 'lastActivityAt'>;
export type SupplierLedgerRecord = Omit<SupplierLedgerEntry, 'balanceAfter'>;
export type PurchaseRecord = Omit<Purchase, 'supplierName' | 'paid' | 'returned' | 'remaining'>;

export interface PaymentRecord {
  id: number;
  supplierId: number;
  purchaseId: number | null;
  accountId: number;
  amount: number;
  date: string;
}

export interface ReturnRecord {
  id: number;
  number: string;
  supplierId: number;
  purchaseId: number | null;
  date: string;
  total: number;
  reason: string;
}

export const suppliers: SupplierRecord[] = [];
export const supplierLedger: SupplierLedgerRecord[] = [];
export const purchases: PurchaseRecord[] = [];
export const payments: PaymentRecord[] = [];
export const returns: ReturnRecord[] = [];

const addLedger = (e: Omit<SupplierLedgerRecord, 'id' | 'createdBy' | 'createdAt'>) => {
  const row = { ...e, id: nextId(supplierLedger), createdBy: CURRENT_USER, createdAt: new Date().toISOString() };
  supplierLedger.push(row);
  return row;
};

// ---------------------------------------------------------------------------- reads

export const supplierBalance = (supplierId: number) =>
  round2(supplierLedger.filter((e) => e.supplierId === supplierId).reduce((s, e) => s + e.credit - e.debit, 0));

export const toSupplier = (r: SupplierRecord): Supplier => {
  const entries = supplierLedger.filter((e) => e.supplierId === r.id);
  return {
    ...r,
    balance: supplierBalance(r.id),
    purchasesCount: purchases.filter((p) => p.supplierId === r.id).length,
    lastActivityAt: entries.reduce<string | null>((l, e) => (!l || e.date > l ? e.date : l), null),
  };
};

export const toPurchase = (p: PurchaseRecord): Purchase => {
  const paid = round2(payments.filter((x) => x.purchaseId === p.id).reduce((s, x) => s + x.amount, 0));
  const returned = round2(returns.filter((x) => x.purchaseId === p.id).reduce((s, x) => s + x.total, 0));
  return {
    ...p,
    supplierName: suppliers.find((s) => s.id === p.supplierId)?.name ?? '—',
    paid,
    returned,
    remaining: Math.max(round2(p.total - paid - returned), 0),
  };
};

// ---------------------------------------------------------------------------- writes

export const createSupplier = (data: Omit<SupplierRecord, 'id' | 'isActive' | 'createdAt'>, opening: number, direction: 'owes' | 'credit', createdAt = new Date().toISOString()) => {
  const rec: SupplierRecord = { ...data, id: nextId(suppliers), isActive: true, createdAt };
  suppliers.push(rec);
  if (opening > 0) {
    addLedger({
      supplierId: rec.id,
      type: 'opening',
      date: dayjs(createdAt).format('YYYY-MM-DD'),
      description: 'رصيد افتتاحي (منقول من السيستم القديم)',
      reference: null,
      credit: direction === 'owes' ? opening : 0,
      debit: direction === 'credit' ? opening : 0,
    });
  }
  return rec;
};

const resolveAccount = (accountId: number | null) => {
  const account = accounts.find((a) => a.id === accountId);
  if (!account) throw new ValidationError('اختار الخزنة اللي هتدفع منها', { accountId: 'اختار الخزنة' });
  return account;
};

export const recordPayment = (input: SupplierPaymentInput) => {
  const supplier = suppliers.find((s) => s.id === input.supplierId);
  if (!supplier) throw new ValidationError('المورد غير موجود');
  if (!(input.amount > 0)) throw new ValidationError('المبلغ لازم يكون أكبر من صفر', { amount: 'المبلغ لازم يكون أكبر من صفر' });
  const account = resolveAccount(input.accountId);

  let purchase: Purchase | undefined;
  if (input.purchaseId) {
    const rec = purchases.find((p) => p.id === input.purchaseId && p.supplierId === supplier.id);
    if (!rec) throw new ValidationError('الفاتورة غير موجودة', { purchaseId: 'الفاتورة غير موجودة' });
    purchase = toPurchase(rec);
    if (input.amount > purchase.remaining + 0.001) {
      throw new ValidationError('المبلغ أكبر من المتبقي على الفاتورة', {
        amount: `المتبقي على الفاتورة ${purchase.remaining} بس. الزيادة سجلها تحت الحساب.`,
      });
    }
  }

  const payment: PaymentRecord = {
    id: nextId(payments),
    supplierId: supplier.id,
    purchaseId: input.purchaseId,
    accountId: account.id,
    amount: round2(input.amount),
    date: input.date,
  };
  payments.push(payment);

  addCashMovement({
    accountId: account.id,
    direction: 'out',
    amount: payment.amount,
    kind: 'supplier_payment',
    description: `دفعة لـ ${supplier.name}${purchase ? ` — فاتورة ${purchase.number}` : ''}`,
    date: input.date,
    sourceType: 'supplier_payment',
    sourceId: payment.id,
  });

  addLedger({
    supplierId: supplier.id,
    type: 'payment',
    date: input.date,
    description: `${purchase ? `دفعة على فاتورة ${purchase.number}` : 'دفعة تحت الحساب'} — ${account.name}${input.notes ? ` (${input.notes})` : ''}`,
    reference: input.reference || purchase?.number || null,
    debit: payment.amount,
    credit: 0,
  });
  return payment;
};

export const createPurchase = (input: PurchaseInput): PurchaseRecord => {
  const supplier = suppliers.find((s) => s.id === input.supplierId);
  if (!supplier) throw new ValidationError('اختار المورد', { supplierId: 'اختار المورد' });
  if (!input.lines.length) throw new ValidationError('ضيف صنف واحد على الأقل');

  const itemIds = input.lines.map((l) => l.itemId);
  if (new Set(itemIds).size !== itemIds.length) throw new ValidationError('فيه صنف متكرر في الفاتورة — اجمعهم في سطر واحد');

  // Validate and price every line before writing anything (all-or-nothing).
  const lines: PurchaseLine[] = input.lines.map((l, index) => {
    const item = inv.items.find((i) => i.id === l.itemId);
    if (!item) throw new ValidationError(`سطر ${index + 1}: الصنف غير موجود`);
    const view = inv.toItem(item);
    if (!(l.quantity > 0)) throw new ValidationError(`سطر ${index + 1}: الكمية لازم تكون أكبر من صفر`);
    if (!(l.unitPrice >= 0)) throw new ValidationError(`سطر ${index + 1}: السعر غير صحيح`);

    if (view.trackingMode === 'roll') {
      if (!Number.isInteger(l.quantity)) throw new ValidationError(`سطر ${index + 1}: عدد الرولات لازم يكون رقم صحيح`);
      if (!(l.rollLength && l.rollLength > 0)) throw new ValidationError(`سطر ${index + 1}: اكتب طول الرول`);
      return {
        id: index + 1,
        itemId: item.id,
        itemName: view.name,
        trackingMode: 'roll',
        quantity: l.quantity,
        unitId: null,
        unitName: 'رول',
        factor: l.rollLength,
        rollLength: l.rollLength,
        unitPrice: l.unitPrice,
        lineTotal: round2(l.quantity * l.unitPrice),
      };
    }
    const factor = l.unitId === view.baseUnitId ? 1 : view.conversions.find((c) => c.unitId === l.unitId)?.factor;
    if (!factor) throw new ValidationError(`سطر ${index + 1}: اختار وحدة`);
    return {
      id: index + 1,
      itemId: item.id,
      itemName: view.name,
      trackingMode: 'quantity',
      quantity: l.quantity,
      unitId: l.unitId,
      unitName: inv.unitName(l.unitId!),
      factor,
      rollLength: null,
      unitPrice: l.unitPrice,
      lineTotal: round2(l.quantity * l.unitPrice),
    };
  });

  const subtotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  if (input.discount < 0 || input.discount > subtotal) throw new ValidationError('الخصم أكبر من إجمالي الفاتورة', { discount: 'الخصم أكبر من الإجمالي' });
  const total = round2(subtotal - input.discount);
  if (input.paidNow < 0 || input.paidNow > total + 0.001) throw new ValidationError('المدفوع أكبر من إجمالي الفاتورة', { paidNow: 'المدفوع أكبر من الإجمالي' });
  if (input.paidNow > 0) resolveAccount(input.accountId);

  const year = dayjs(input.date).year();
  const seq = purchases.filter((p) => p.number.startsWith(`PUR-${year}`)).length + 1;
  const rec: PurchaseRecord = {
    id: nextId(purchases),
    number: `PUR-${year}-${String(seq).padStart(4, '0')}`,
    supplierId: supplier.id,
    supplierInvoiceNo: input.supplierInvoiceNo,
    date: input.date,
    lines,
    subtotal,
    discount: input.discount,
    total,
    notes: input.notes,
    createdBy: CURRENT_USER,
    createdAt: new Date().toISOString(),
  };
  purchases.push(rec);

  // Stock in. The invoice discount is spread proportionally into the unit cost.
  const costRatio = subtotal > 0 ? total / subtotal : 0;
  lines.forEach((l) => {
    if (l.trackingMode === 'roll') {
      for (let k = 0; k < l.quantity; k++) {
        const roll = inv.createRoll(l.itemId, l.rollLength!, input.date);
        inv.addMovement({
          itemId: l.itemId, rollId: roll.id, type: 'purchase', quantity: l.rollLength!,
          enteredQuantity: l.rollLength!, enteredUnitName: inv.unitName(inv.baseUnitOf(inv.items.find((i) => i.id === l.itemId)!)),
          date: input.date, note: `فاتورة شراء من ${supplier.name}`, reference: rec.number,
          unitCost: round2((l.unitPrice / l.rollLength!) * costRatio),
        });
      }
    } else {
      inv.addMovement({
        itemId: l.itemId, rollId: null, type: 'purchase', quantity: inv.round(l.quantity * l.factor),
        enteredQuantity: l.quantity, enteredUnitName: l.unitName,
        date: input.date, note: `فاتورة شراء من ${supplier.name}`, reference: rec.number,
        unitCost: Math.round(((l.unitPrice / l.factor) * costRatio) * 10000) / 10000,
      });
    }
  });

  addLedger({
    supplierId: supplier.id,
    type: 'purchase',
    date: input.date,
    description: `فاتورة شراء ${rec.number}${input.supplierInvoiceNo ? ` (فاتورة المورد ${input.supplierInvoiceNo})` : ''}`,
    reference: rec.number,
    debit: 0,
    credit: total,
  });

  if (input.paidNow > 0) {
    recordPayment({
      supplierId: supplier.id,
      purchaseId: rec.id,
      accountId: input.accountId!,
      amount: input.paidNow,
      date: input.date,
      reference: rec.number,
      notes: null,
    });
  }
  return rec;
};

export const createReturn = (input: PurchaseReturnInput): ReturnRecord => {
  const supplier = suppliers.find((s) => s.id === input.supplierId);
  if (!supplier) throw new ValidationError('المورد غير موجود');
  if (!input.lines.length) throw new ValidationError('ضيف صنف واحد على الأقل');
  if (input.reason.trim().length < 3) throw new ValidationError('اكتب سبب المرتجع', { reason: 'اكتب سبب المرتجع' });

  let purchase: Purchase | undefined;
  if (input.purchaseId) {
    const rec = purchases.find((p) => p.id === input.purchaseId && p.supplierId === supplier.id);
    if (!rec) throw new ValidationError('الفاتورة غير موجودة');
    purchase = toPurchase(rec);
  }

  const prepared = input.lines.map((l, index) => {
    const item = inv.items.find((i) => i.id === l.itemId);
    if (!item) throw new ValidationError(`سطر ${index + 1}: الصنف غير موجود`);
    const view = inv.toItem(item);
    if (!(l.unitPrice >= 0)) throw new ValidationError(`سطر ${index + 1}: السعر غير صحيح`);
    if (view.trackingMode === 'roll') {
      const roll = inv.rolls.find((r) => r.id === l.rollId && r.itemId === item.id && r.status === 'open');
      if (!roll) throw new ValidationError(`سطر ${index + 1}: اختار رول مفتوح`);
      if (!(l.length && l.length > 0 && l.length <= roll.remaining)) {
        throw new ValidationError(`سطر ${index + 1}: رول ${roll.code} فاضل فيه ${roll.remaining} بس`);
      }
      return { view, roll, base: l.length, entered: l.length, unitName: view.baseUnitName, value: round2(l.length * l.unitPrice) };
    }
    const factor = l.unitId === view.baseUnitId ? 1 : view.conversions.find((c) => c.unitId === l.unitId)?.factor;
    if (!factor) throw new ValidationError(`سطر ${index + 1}: اختار وحدة`);
    if (!(l.quantity > 0)) throw new ValidationError(`سطر ${index + 1}: الكمية لازم تكون أكبر من صفر`);
    return { view, roll: null, base: inv.round(l.quantity * factor), entered: l.quantity, unitName: inv.unitName(l.unitId!), value: round2(l.quantity * l.unitPrice) };
  });

  const total = round2(prepared.reduce((s, p) => s + p.value, 0));
  if (purchase && total > purchase.total - purchase.returned + 0.001) {
    throw new ValidationError(`قيمة المرتجع أكبر من قيمة الفاتورة ${purchase.number}`);
  }

  const seq = returns.length + 1;
  const ret: ReturnRecord = {
    id: nextId(returns),
    number: `RET-${dayjs(input.date).year()}-${String(seq).padStart(4, '0')}`,
    supplierId: supplier.id,
    purchaseId: input.purchaseId,
    date: input.date,
    total,
    reason: input.reason.trim(),
  };
  returns.push(ret);

  prepared.forEach((p) => {
    if (p.roll) {
      p.roll.remaining = inv.round(p.roll.remaining - p.base);
      if (p.roll.remaining === 0) {
        p.roll.status = 'closed';
        p.roll.closedAt = input.date;
      }
    }
    inv.addMovement({
      itemId: p.view.id, rollId: p.roll?.id ?? null, type: 'purchase_return', quantity: -p.base,
      enteredQuantity: p.entered, enteredUnitName: p.unitName,
      date: input.date, note: `مرتجع لـ ${supplier.name}: ${ret.reason}`, reference: ret.number,
    });
  });

  addLedger({
    supplierId: supplier.id,
    type: 'return',
    date: input.date,
    description: `مرتجع ${ret.number}${purchase ? ` على فاتورة ${purchase.number}` : ''} — ${ret.reason}`,
    reference: ret.number,
    debit: total,
    credit: 0,
  });
  return ret;
};

// ---------------------------------------------------------------------------- seed

const ago = (n: number) => dayjs().subtract(n, 'day');

const ahram = createSupplier({ name: 'شركة الأهرام لتجارة الورق', phone: '01001112233', phone2: null, address: 'الفجالة — القاهرة', notes: null }, 42000, 'owes', ago(120).toISOString());
const nile = createSupplier({ name: 'مؤسسة النيل للأحبار', phone: '01113334455', phone2: '0225901234', address: 'باب الشعرية', notes: 'بيوصّل لحد المطبعة' }, 8500, 'owes', ago(90).toISOString());
const flex = createSupplier({ name: 'المصرية لخامات الإعلان', phone: '01225556677', phone2: null, address: 'العاشر من رمضان', notes: null }, 0, 'owes', ago(60).toISOString());
createSupplier({ name: 'مكتبة السلام للأدوات', phone: '01557778899', phone2: null, address: null, notes: null }, 1200, 'credit', ago(40).toISOString());

createPurchase({
  supplierId: ahram.id, supplierInvoiceNo: '7781', date: ago(20).format('YYYY-MM-DD'),
  lines: [{ itemId: 4, quantity: 10, unitId: 2, rollLength: null, unitPrice: 1450 }],
  discount: 500, paidNow: 6000, accountId: 1, notes: null,
});
createPurchase({
  supplierId: nile.id, supplierInvoiceNo: null, date: ago(9).format('YYYY-MM-DD'),
  lines: [{ itemId: 6, quantity: 2, unitId: 5, rollLength: null, unitPrice: 650 }, { itemId: 8, quantity: 1.5, unitId: 5, rollLength: null, unitPrice: 900 }],
  discount: 0, paidNow: 0, accountId: null, notes: 'آجل لآخر الشهر',
});
createPurchase({
  supplierId: flex.id, supplierInvoiceNo: 'F-2291', date: ago(25).format('YYYY-MM-DD'),
  lines: [{ itemId: 10, quantity: 2, unitId: null, rollLength: 50, unitPrice: 2400 }],
  discount: 0, paidNow: 4800, accountId: 4, notes: null,
});
recordPayment({ supplierId: ahram.id, purchaseId: null, accountId: 4, amount: 15000, date: ago(10).format('YYYY-MM-DD'), reference: null, notes: null });
