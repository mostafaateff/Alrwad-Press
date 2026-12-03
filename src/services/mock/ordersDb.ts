/**
 * Customer orders mock. Money rules mirror the customer ledger design:
 * - the order total is a debit on the customer; payments are credits
 * - editing an order never rewrites history: the difference is posted as a new ledger line
 * - cancelling posts a credit for the full total; money already paid stays as customer credit
 */
import dayjs from 'dayjs';
import type { OrderStatus, PaymentInput } from '../../types/domain';
import { ORDER_STATUS_FLOW } from '../../types/domain';
import type { CreateOrderInput, Order, OrderInput, OrderSettings } from '../../types/orders';
import {
  accounts,
  addLedgerEntry,
  CURRENT_USER,
  customerBalance,
  customerRecords,
  ledger,
  nextId,
  orders,
  type OrderRecord,
} from './db';
import { orders as productionOrders } from './productionDb';
import { addCashMovement } from './treasuryDb';

export class OrderError extends Error {
  fieldErrors?: Record<string, string>;
  constructor(message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.fieldErrors = fieldErrors;
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const settings: OrderSettings = {
  nextNumber: 11879,
  numberWidth: 6,
  nextTaxNumber: 22,
  taxRate: 14,
  shop: {
    name: 'مطبعة الرواد',
    tagline: 'رواد الطباعة الحديثة',
    address: '',
    phones: ['01227345183', '01009858880'],
    whatsapp: '01017632932',
    receiptTerms: [
      'المطبعة غير مسئولة عن أي أخطاء في البيانات بعد مراجعة العميل للبروفة',
      'لا يتم تسليم المطبوعات إلا بإحضار هذا الإيصال',
      'العربون لا يرد',
    ],
  },
};

// ---------------------------------------------------------------------------- reads

export const toOrder = (o: OrderRecord): Order => {
  const customer = customerRecords.find((c) => c.id === o.customerId);
  const payments = ledger
    .filter((e) => e.orderId === o.id && e.type === 'payment')
    .map((e) => ({ id: e.id, date: e.date, amount: e.credit, description: e.description, reference: e.reference }));
  const balance = customerBalance(o.customerId);
  const remaining = o.status === 'cancelled' ? 0 : Math.max(round2(o.total - o.paid), 0);
  return {
    ...o,
    customerName: customer?.name ?? o.customerName,
    customerPhone: customer?.phone ?? '',
    remaining,
    payments,
    previousBalance: round2(balance - remaining),
    totalDue: balance,
    productionOrders: productionOrders
      .filter((p) => p.orderId === o.id)
      .map((p) => ({ id: p.id, number: p.number, type: p.type, status: p.status, jobName: p.jobName })),
  };
};

// ---------------------------------------------------------------------------- payments (shared with the customers screen)

export const recordCustomerPayment = (input: PaymentInput & { orderId: number | null }) => {
  if (!(input.amount > 0)) throw new OrderError('المبلغ لازم يكون أكبر من صفر', { amount: 'المبلغ لازم يكون أكبر من صفر' });
  const account = accounts.find((a) => a.id === input.accountId && a.isActive);
  if (!account) throw new OrderError('اختار الخزنة', { accountId: 'اختار الخزنة' });
  const customer = customerRecords.find((c) => c.id === input.customerId);
  if (!customer) throw new OrderError('العميل غير موجود');

  let order: OrderRecord | undefined;
  if (input.orderId) {
    order = orders.find((o) => o.id === input.orderId && o.customerId === input.customerId);
    if (!order || order.status === 'cancelled') throw new OrderError('الأوردر غير موجود', { orderId: 'الأوردر غير موجود' });
    const remaining = round2(order.total - order.paid);
    if (input.amount > remaining + 0.001) {
      throw new OrderError('المبلغ أكبر من المتبقي على الأوردر', {
        amount: `المتبقي على الأوردر ${remaining} بس. الزيادة سجلها كدفعة تحت الحساب.`,
      });
    }
    order.paid = round2(order.paid + input.amount);
    order.remaining = Math.max(round2(order.total - order.paid), 0);
  }

  addCashMovement({
    accountId: account.id,
    direction: 'in',
    amount: input.amount,
    kind: 'customer_payment',
    description: `تحصيل من ${customer.name}${order ? ` — أوردر #${order.orderNumber}` : ''}`,
    date: input.paidAt,
    sourceType: 'customer_payment',
    sourceId: input.customerId,
  });
  addLedgerEntry({
    customerId: input.customerId,
    type: 'payment',
    date: input.paidAt,
    description: `${order ? `دفعة على أوردر #${order.orderNumber}` : 'دفعة تحت الحساب'} — ${account.name}${input.notes ? ` (${input.notes})` : ''}`,
    reference: input.reference || order?.orderNumber || null,
    orderId: order?.id ?? null,
    debit: 0,
    credit: round2(input.amount),
  });
};

// ---------------------------------------------------------------------------- writes

const computeTotals = (input: OrderInput) => {
  if (!input.lines.length) throw new OrderError('ضيف بند واحد على الأقل');
  input.lines.forEach((l, i) => {
    if (l.description.trim().length < 2) throw new OrderError(`بند ${i + 1}: اكتب وصف الشغلانة`);
    if (!(l.amount > 0)) throw new OrderError(`بند ${i + 1}: اكتب المبلغ`);
    if (l.quantity !== null && !(l.quantity > 0)) throw new OrderError(`بند ${i + 1}: العدد غير صحيح`);
  });
  const subtotal = round2(input.lines.reduce((s, l) => s + l.amount, 0));
  if (input.discount < 0 || input.discount > subtotal) throw new OrderError('الخصم أكبر من الإجمالي', { discount: 'الخصم أكبر من الإجمالي' });
  const taxRate = input.isTaxInvoice ? settings.taxRate : 0;
  const taxable = round2(subtotal - input.discount);
  const taxAmount = round2((taxable * taxRate) / 100);
  return { subtotal, taxRate, taxAmount, total: round2(taxable + taxAmount) };
};

const assertDates = (input: OrderInput) => {
  if (dayjs(input.date).isAfter(dayjs(), 'day')) throw new OrderError('ما ينفعش تاريخ في المستقبل', { date: 'ما ينفعش تاريخ في المستقبل' });
  if (input.dueDate && input.dueDate < input.date) throw new OrderError('ميعاد التسليم قبل تاريخ الأوردر', { dueDate: 'قبل تاريخ الأوردر' });
};

const nextTaxNumber = (date: string) => {
  const n = `TAX-${dayjs(date).year()}-${String(settings.nextTaxNumber).padStart(4, '0')}`;
  settings.nextTaxNumber += 1;
  return n;
};

const linesFrom = (input: OrderInput) =>
  input.lines.map((l, i) => ({ id: i + 1, description: l.description.trim(), department: l.department, quantity: l.quantity, amount: round2(l.amount) }));

export const createOrder = (input: CreateOrderInput): OrderRecord => {
  const customer = customerRecords.find((c) => c.id === input.customerId);
  if (!customer || !customer.isActive) throw new OrderError('اختار العميل', { customerId: 'اختار العميل' });
  assertDates(input);
  const totals = computeTotals(input);
  if (input.deposit && input.deposit.amount > totals.total + 0.001) throw new OrderError('العربون أكبر من إجمالي الأوردر', { depositAmount: 'أكبر من الإجمالي' });
  if (input.deposit && !accounts.some((a) => a.id === input.deposit!.accountId && a.isActive)) throw new OrderError('اختار الخزنة', { depositAccountId: 'اختار الخزنة' });

  const id = Math.max(nextId(orders), 1251);
  const number = String(settings.nextNumber).padStart(settings.numberWidth, '0');
  const now = new Date().toISOString();
  const rec: OrderRecord = {
    id,
    orderNumber: number,
    customerId: customer.id,
    customerName: customer.name,
    departments: [...new Set(input.lines.map((l) => l.department))],
    status: 'received',
    dueDate: input.dueDate,
    total: totals.total,
    paid: 0,
    remaining: totals.total,
    isTaxInvoice: input.isTaxInvoice,
    createdAt: now,
    date: input.date,
    lines: linesFrom(input),
    subtotal: totals.subtotal,
    discount: round2(input.discount),
    taxRate: totals.taxRate,
    taxAmount: totals.taxAmount,
    taxInvoiceNumber: input.isTaxInvoice ? nextTaxNumber(input.date) : null,
    notes: input.notes,
    cancelReason: null,
    history: [{ status: 'received', at: now, by: CURRENT_USER, note: null }],
    createdBy: CURRENT_USER,
  };
  orders.unshift(rec);
  settings.nextNumber += 1;

  addLedgerEntry({
    customerId: customer.id,
    type: 'order',
    date: input.date,
    description: `أوردر #${number}${rec.taxInvoiceNumber ? ` (فاتورة ضريبية ${rec.taxInvoiceNumber})` : ''}`,
    reference: number,
    orderId: id,
    debit: totals.total,
    credit: 0,
  });

  if (input.deposit && input.deposit.amount > 0) {
    recordCustomerPayment({
      customerId: customer.id,
      orderId: id,
      accountId: input.deposit.accountId,
      amount: input.deposit.amount,
      paidAt: input.date,
      reference: input.deposit.reference,
      notes: 'عربون',
    });
  }
  return rec;
};

const requireEditable = (id: number) => {
  const o = orders.find((x) => x.id === id);
  if (!o) throw new OrderError('الأوردر غير موجود');
  if (o.status === 'cancelled') throw new OrderError('الأوردر ملغي');
  return o;
};

export const updateOrder = (id: number, input: OrderInput) => {
  const o = requireEditable(id);
  if (o.status === 'delivered') throw new OrderError('الأوردر اتسلّم — ما ينفعش يتعدّل');
  if (input.customerId !== o.customerId) throw new OrderError('ما ينفعش تغيّر عميل أوردر موجود — الغيه واعمل أوردر جديد');
  assertDates(input);
  const totals = computeTotals(input);
  if (totals.total + 0.001 < o.paid) throw new OrderError(`الإجمالي الجديد أقل من المدفوع (${o.paid})`);

  const diff = round2(totals.total - o.total);
  if (input.isTaxInvoice && !o.taxInvoiceNumber) o.taxInvoiceNumber = nextTaxNumber(input.date);
  if (!input.isTaxInvoice && o.taxInvoiceNumber) {
    // A tax invoice number, once issued, is never reused or dropped silently.
    throw new OrderError(`الأوردر ليه فاتورة ضريبية ${o.taxInvoiceNumber} — ما ينفعش تلغيها من هنا`);
  }
  Object.assign(o, {
    date: input.date,
    dueDate: input.dueDate,
    lines: linesFrom(input),
    departments: [...new Set(input.lines.map((l) => l.department))],
    subtotal: totals.subtotal,
    discount: round2(input.discount),
    taxRate: totals.taxRate,
    taxAmount: totals.taxAmount,
    total: totals.total,
    remaining: Math.max(round2(totals.total - o.paid), 0),
    isTaxInvoice: input.isTaxInvoice,
    notes: input.notes,
  });
  if (diff !== 0) {
    addLedgerEntry({
      customerId: o.customerId,
      type: 'adjustment',
      date: dayjs().format('YYYY-MM-DD'),
      description: `تعديل أوردر #${o.orderNumber} (${diff > 0 ? 'زيادة' : 'نقص'} ${Math.abs(diff)})`,
      reference: o.orderNumber,
      orderId: o.id,
      debit: diff > 0 ? diff : 0,
      credit: diff < 0 ? -diff : 0,
    });
  }
  o.history.push({ status: 'edited', at: new Date().toISOString(), by: CURRENT_USER, note: diff ? `الإجمالي اتغير ${diff > 0 ? '+' : ''}${diff}` : null });
};

export const setStatus = (id: number, status: OrderStatus) => {
  const o = requireEditable(id);
  if (status === 'cancelled') throw new OrderError('استخدم إلغاء الأوردر');
  const from = ORDER_STATUS_FLOW.indexOf(o.status);
  const to = ORDER_STATUS_FLOW.indexOf(status);
  if (to < 0 || to === from) throw new OrderError('حالة غير صحيحة');
  if (o.status === 'delivered' && to < from - 1) throw new OrderError('الأوردر اتسلّم');
  o.status = status;
  o.history.push({ status, at: new Date().toISOString(), by: CURRENT_USER, note: null });
};

export const cancelOrder = (id: number, reason: string) => {
  const o = requireEditable(id);
  if (o.status === 'delivered') throw new OrderError('الأوردر اتسلّم — ما ينفعش يتلغي');
  if (reason.trim().length < 3) throw new OrderError('اكتب سبب الإلغاء', { reason: 'اكتب سبب الإلغاء' });
  addLedgerEntry({
    customerId: o.customerId,
    type: 'reversal',
    date: dayjs().format('YYYY-MM-DD'),
    description: `إلغاء أوردر #${o.orderNumber}: ${reason.trim()}`,
    reference: o.orderNumber,
    orderId: o.id,
    debit: 0,
    credit: o.total,
  });
  o.status = 'cancelled';
  o.cancelReason = reason.trim();
  o.remaining = 0;
  o.history.push({ status: 'cancelled', at: new Date().toISOString(), by: CURRENT_USER, note: reason.trim() });
};

