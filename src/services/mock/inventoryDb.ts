/**
 * In-memory inventory store (mock until the Laravel API exists).
 * Rules mirrored from the agreed backend design:
 * - stock is the sum of movements (never stored), always in the item's base unit
 * - movements are append-only
 * - anything that has been used can only be deactivated, never deleted
 */
import dayjs from 'dayjs';
import type {
  AttributeKind,
  AttributeOption,
  CategoryAttribute,
  InventoryCategory,
  InventoryItem,
  MovementType,
  Roll,
  StockMovement,
  TrackingMode,
  Unit,
  UnitConversion,
} from '../../types/inventory';
import { CURRENT_USER, nextId } from './db';

// ---------------------------------------------------------------------------- records

export type UnitRecord = Omit<Unit, 'usageCount'>;
export type OptionRecord = Omit<AttributeOption, 'usageCount'>;
export type AttributeRecord = Omit<CategoryAttribute, 'options'>;
export type CategoryRecord = Omit<InventoryCategory, 'attributes' | 'itemsCount'>;
export interface ItemRecord {
  id: number;
  categoryId: number;
  optionIds: number[];
  conversions: UnitConversion[];
  minStock: number | null;
  isActive: boolean;
  createdAt: string;
}
export type MovementRecord = Omit<StockMovement, 'balanceAfter' | 'rollCode' | 'createdBy' | 'createdAt'> & {
  createdBy: string;
  createdAt: string;
};

export const units: UnitRecord[] = [
  { id: 1, name: 'فرخ', decimals: 0, isActive: true },
  { id: 2, name: 'رزمة', decimals: 0, isActive: true },
  { id: 3, name: 'باكو', decimals: 0, isActive: true },
  { id: 4, name: 'متر', decimals: 2, isActive: true },
  { id: 5, name: 'كيلو', decimals: 3, isActive: true },
  { id: 6, name: 'علبة', decimals: 0, isActive: true },
  { id: 7, name: 'كرتونة', decimals: 0, isActive: true },
];

export const categories: CategoryRecord[] = [
  { id: 1, name: 'ورق', trackingMode: 'quantity', baseUnitId: 1, defaultConversions: [{ unitId: 2, factor: 500 }, { unitId: 3, factor: 250 }], isActive: true },
  { id: 2, name: 'خامات أوت دور', trackingMode: 'roll', baseUnitId: 4, defaultConversions: [], isActive: true },
  { id: 3, name: 'أحبار', trackingMode: 'quantity', baseUnitId: 5, defaultConversions: [], isActive: true },
  { id: 4, name: 'سلوفان', trackingMode: 'roll', baseUnitId: 4, defaultConversions: [], isActive: true },
];

export const attributes: AttributeRecord[] = [
  { id: 1, categoryId: 1, name: 'النوع', kind: 'list', unitLabel: null, sortOrder: 1, isActive: true },
  { id: 2, categoryId: 1, name: 'الجرام', kind: 'measure', unitLabel: 'جرام', sortOrder: 2, isActive: true },
  { id: 3, categoryId: 1, name: 'المقاس', kind: 'size', unitLabel: 'سم', sortOrder: 3, isActive: true },
  { id: 4, categoryId: 2, name: 'النوع', kind: 'list', unitLabel: null, sortOrder: 1, isActive: true },
  { id: 5, categoryId: 2, name: 'العرض', kind: 'measure', unitLabel: 'سم', sortOrder: 2, isActive: true },
  { id: 6, categoryId: 3, name: 'اللون', kind: 'list', unitLabel: null, sortOrder: 1, isActive: true },
  { id: 7, categoryId: 3, name: 'النوع', kind: 'list', unitLabel: null, sortOrder: 2, isActive: true },
  { id: 8, categoryId: 4, name: 'النوع', kind: 'list', unitLabel: null, sortOrder: 1, isActive: true },
  { id: 9, categoryId: 4, name: 'العرض', kind: 'measure', unitLabel: 'سم', sortOrder: 2, isActive: true },
];

let optSeq = 1;
const list = (attributeId: number, label: string): OptionRecord => ({ id: optSeq++, attributeId, label, value: null, width: null, height: null, isActive: true });
const measure = (attributeId: number, value: number): OptionRecord => ({ id: optSeq++, attributeId, label: null, value, width: null, height: null, isActive: true });
const size = (attributeId: number, label: string | null, width: number, height: number): OptionRecord => ({ id: optSeq++, attributeId, label, value: null, width, height, isActive: true });

export const options: OptionRecord[] = [
  list(1, 'كوشيه'), list(1, 'سرينا'), list(1, 'كوشيه مط'), list(1, 'دوبلكس'),
  ...[80, 100, 120, 150, 200, 250, 300].map((g) => measure(2, g)),
  size(3, 'سليم', 70, 100), size(3, 'جاير', 66, 88), size(3, 'جاير', 61, 84.5), size(3, 'A4', 21, 29.7),
  list(4, 'بانر فليكس'), list(4, 'ستيكر فينيل'), list(4, 'ون واي فيجن'), list(4, 'باك ليت'),
  ...[100, 127, 152, 320].map((w) => measure(5, w)),
  list(6, 'سيان'), list(6, 'ماجنتا'), list(6, 'أصفر'), list(6, 'أسود'),
  list(7, 'أوفست'), list(7, 'سولفنت'),
  list(8, 'لامع'), list(8, 'مط'),
  measure(9, 70), measure(9, 100),
];

const opt = (attributeId: number, match: string | number) =>
  options.find(
    (o) =>
      o.attributeId === attributeId &&
      (o.label === match || o.value === match || (typeof match === 'string' && `${o.label} ${o.width}×${o.height}` === match)),
  )!.id;

export const items: ItemRecord[] = [];
export const rolls: Roll[] = [];
export const movements: MovementRecord[] = [];

// ---------------------------------------------------------------------------- write helpers

export const addMovement = (m: Omit<MovementRecord, 'id' | 'createdBy' | 'createdAt'>) => {
  const row: MovementRecord = { ...m, id: nextId(movements), createdBy: CURRENT_USER, createdAt: new Date().toISOString() };
  movements.push(row);
  return row;
};

export const createRoll = (itemId: number, length: number, date: string): Roll => {
  const roll: Roll = {
    id: nextId(rolls),
    itemId,
    code: `R-${String(nextId(rolls)).padStart(4, '0')}`,
    initialLength: length,
    remaining: length,
    status: 'open',
    receivedAt: date,
    closedAt: null,
  };
  rolls.push(roll);
  return roll;
};

// ---------------------------------------------------------------------------- seed

const daysAgo = (n: number) => dayjs().subtract(n, 'day').format('YYYY-MM-DD');

const seedItem = (categoryId: number, optionIds: number[], minStock: number | null, conversions?: UnitConversion[]) => {
  const cat = categories.find((c) => c.id === categoryId)!;
  const item: ItemRecord = {
    id: nextId(items),
    categoryId,
    optionIds,
    conversions: conversions ?? cat.defaultConversions.map((c) => ({ ...c })),
    minStock,
    isActive: true,
    createdAt: dayjs().subtract(60, 'day').toISOString(),
  };
  items.push(item);
  return item;
};

const seedQty = (item: ItemRecord, steps: [MovementType, number, number, string | null][]) => {
  steps.forEach(([type, quantity, ago, note]) =>
    addMovement({
      itemId: item.id, rollId: null, type, quantity,
      enteredQuantity: Math.abs(quantity), enteredUnitName: unitName(baseUnitOf(item)),
      date: daysAgo(ago), note, reference: null,
    }),
  );
};

const seedRolls = (item: ItemRecord, lengths: number[], used: number[]) => {
  lengths.forEach((len, i) => {
    const roll = createRoll(item.id, len, daysAgo(40 - i));
    addMovement({ itemId: item.id, rollId: roll.id, type: 'opening', quantity: len, enteredQuantity: len, enteredUnitName: 'متر', date: daysAgo(40 - i), note: 'رصيد افتتاحي', reference: null });
    if (used[i]) {
      roll.remaining -= used[i];
      addMovement({ itemId: item.id, rollId: roll.id, type: 'out', quantity: -used[i], enteredQuantity: used[i], enteredUnitName: 'متر', date: daysAgo(10 - i), note: 'صرف يدوي', reference: null });
    }
  });
};

export const unitName = (id: number) => units.find((u) => u.id === id)?.name ?? '—';
export const baseUnitOf = (item: ItemRecord) => categories.find((c) => c.id === item.categoryId)!.baseUnitId;

// Paper
seedQty(seedItem(1, [opt(1, 'كوشيه'), opt(2, 300), opt(3, 'سليم 70×100')], 1000), [['opening', 6500, 45, 'رصيد افتتاحي'], ['out', -1250, 12, 'صرف يدوي'], ['out', -500, 3, 'صرف يدوي']]);
seedQty(seedItem(1, [opt(1, 'كوشيه'), opt(2, 250), opt(3, 'جاير 66×88')], 1000), [['opening', 2000, 45, 'رصيد افتتاحي'], ['out', -1300, 5, 'صرف يدوي']]);
seedQty(seedItem(1, [opt(1, 'كوشيه'), opt(2, 200), opt(3, 'سليم 70×100')], null), [['opening', 3750, 45, 'رصيد افتتاحي']]);
seedQty(seedItem(1, [opt(1, 'سرينا'), opt(2, 80), opt(3, 'جاير 61×84.5')], 2000, [{ unitId: 2, factor: 500 }, { unitId: 3, factor: 100 }]), [['opening', 12000, 45, 'رصيد افتتاحي'], ['out', -2500, 8, 'صرف يدوي']]);
seedQty(seedItem(1, [opt(1, 'سرينا'), opt(2, 120), opt(3, 'سليم 70×100')], null), [['opening', 1500, 45, 'رصيد افتتاحي']]);
// Inks
seedQty(seedItem(3, [opt(6, 'سيان'), opt(7, 'أوفست')], 2), [['opening', 8.5, 45, 'رصيد افتتاحي'], ['out', -1.25, 4, 'صرف يدوي']]);
seedQty(seedItem(3, [opt(6, 'أسود'), opt(7, 'أوفست')], 2), [['opening', 3, 45, 'رصيد افتتاحي'], ['out', -1.5, 2, 'صرف يدوي']]);
seedQty(seedItem(3, [opt(6, 'ماجنتا'), opt(7, 'سولفنت')], 1), [['opening', 4, 45, 'رصيد افتتاحي']]);
// Out-door rolls
seedRolls(seedItem(2, [opt(4, 'بانر فليكس'), opt(5, 320)], 50), [50, 50, 50], [38, 0, 0]);
seedRolls(seedItem(2, [opt(4, 'بانر فليكس'), opt(5, 152)], 30), [50, 50], [42, 0]);
seedRolls(seedItem(2, [opt(4, 'ستيكر فينيل'), opt(5, 127)], 20), [50], [35]);
// Lamination
seedRolls(seedItem(4, [opt(8, 'لامع'), opt(9, 70)], 200), [3000, 3000], [2100, 0]);

// Photocopy paper (A4 reams)
seedQty(seedItem(1, [opt(1, 'سرينا'), opt(2, 80), opt(3, 'A4 21×29.7')], 5000, [{ unitId: 2, factor: 500 }]), [['opening', 20000, 45, 'رصيد افتتاحي'], ['out', -2500, 6, 'صرف يدوي']]);

// ---------------------------------------------------------------------------- read helpers

export const optionLabel = (o: OptionRecord, attr: AttributeRecord): string => {
  switch (attr.kind) {
    case 'measure':
      return `${o.value}${attr.unitLabel ? ` ${attr.unitLabel}` : ''}`;
    case 'size':
      // LTR isolate keeps "70×100" from flipping inside Arabic text.
      return `${o.label ? `${o.label} ` : ''}\u2066${o.width}×${o.height}\u2069`;
    default:
      return o.label ?? '';
  }
};

const sortedAttributes = (categoryId: number) =>
  attributes.filter((a) => a.categoryId === categoryId).sort((a, b) => a.sortOrder - b.sortOrder);

export const itemName = (item: Pick<ItemRecord, 'categoryId' | 'optionIds'>) =>
  sortedAttributes(item.categoryId)
    .map((attr) => {
      const o = options.find((x) => x.attributeId === attr.id && item.optionIds.includes(x.id));
      return o ? optionLabel(o, attr) : null;
    })
    .filter(Boolean)
    .join(' ');

export const itemStock = (itemId: number) =>
  round(movements.filter((m) => m.itemId === itemId).reduce((s, m) => s + m.quantity, 0));

export const round = (n: number) => Math.round(n * 1000) / 1000;

export const unitUsage = (unitId: number) =>
  categories.filter((c) => c.baseUnitId === unitId || c.defaultConversions.some((d) => d.unitId === unitId)).length +
  items.filter((i) => i.conversions.some((c) => c.unitId === unitId)).length;

export const optionUsage = (optionId: number) => items.filter((i) => i.optionIds.includes(optionId)).length;

export const toUnit = (u: UnitRecord): Unit => ({ ...u, usageCount: unitUsage(u.id) });

export const toCategory = (c: CategoryRecord): InventoryCategory => ({
  ...c,
  itemsCount: items.filter((i) => i.categoryId === c.id).length,
  attributes: sortedAttributes(c.id).map((a) => ({
    ...a,
    options: options
      .filter((o) => o.attributeId === a.id)
      .map((o) => ({ ...o, usageCount: optionUsage(o.id) }))
      .sort((x, y) => (x.value ?? 0) - (y.value ?? 0)),
  })),
});

export const toItem = (i: ItemRecord): InventoryItem => {
  const cat = categories.find((c) => c.id === i.categoryId)!;
  const base = units.find((u) => u.id === cat.baseUnitId)!;
  const itemMovements = movements.filter((m) => m.itemId === i.id);
  return {
    id: i.id,
    categoryId: cat.id,
    categoryName: cat.name,
    trackingMode: cat.trackingMode as TrackingMode,
    name: itemName(i),
    optionIds: [...i.optionIds],
    baseUnitId: base.id,
    baseUnitName: base.name,
    baseUnitDecimals: base.decimals,
    conversions: i.conversions.map((c) => ({ ...c, unitName: unitName(c.unitId) })),
    minStock: i.minStock,
    isActive: i.isActive,
    stock: itemStock(i.id),
    openRolls: rolls.filter((r) => r.itemId === i.id && r.status === 'open').length,
    lastMovementAt: itemMovements.reduce<string | null>((l, m) => (!l || m.date > l ? m.date : l), null),
    createdAt: i.createdAt,
  };
};

export const kindNeedsUnitLabel = (kind: AttributeKind) => kind === 'measure';
