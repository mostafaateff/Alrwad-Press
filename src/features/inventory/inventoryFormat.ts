import type { AttributeOption, CategoryAttribute, InventoryItem, MovementType } from '../../types/inventory';

const qtyFormatter = (decimals: number) =>
  new Intl.NumberFormat('ar-EG-u-nu-latn', { maximumFractionDigits: decimals, minimumFractionDigits: 0 });

export const formatQty = (value: number, decimals = 3) => qtyFormatter(decimals).format(value);

/**
 * "12 رزمة + 230 فرخ" for items with conversions, "8.5 كيلو" otherwise.
 * Uses the largest unit that fits so the warehouse reads stock the way they count it.
 */
export const formatStock = (item: Pick<InventoryItem, 'stock' | 'baseUnitName' | 'baseUnitDecimals' | 'conversions'>): string => {
  const { stock, baseUnitName, baseUnitDecimals } = item;
  const abs = Math.abs(stock);
  const sign = stock < 0 ? '-' : '';
  const largest = [...item.conversions].sort((a, b) => b.factor - a.factor).find((c) => abs >= c.factor);
  if (!largest) return `${sign}${formatQty(abs, baseUnitDecimals)} ${baseUnitName}`;
  const whole = Math.floor(abs / largest.factor);
  const rest = Math.round((abs - whole * largest.factor) * 1000) / 1000;
  return `${sign}${formatQty(whole, 0)} ${largest.unitName}${rest ? ` + ${formatQty(rest, baseUnitDecimals)} ${baseUnitName}` : ''}`;
};

export const formatBase = (item: Pick<InventoryItem, 'stock' | 'baseUnitName' | 'baseUnitDecimals'>, value = item.stock) =>
  `${formatQty(value, item.baseUnitDecimals)} ${item.baseUnitName}`;

export type StockLevel = 'negative' | 'out' | 'low' | 'ok';

export const stockLevel = (item: Pick<InventoryItem, 'stock' | 'minStock'>): StockLevel => {
  if (item.stock < 0) return 'negative';
  if (item.stock === 0) return 'out';
  if (item.minStock !== null && item.stock <= item.minStock) return 'low';
  return 'ok';
};

export const STOCK_LEVEL_COLOR: Record<StockLevel, 'error' | 'warning' | 'success' | 'default'> = {
  negative: 'error',
  out: 'error',
  low: 'warning',
  ok: 'success',
};

export const MOVEMENT_COLOR: Record<MovementType, 'default' | 'primary' | 'success' | 'error' | 'warning' | 'info'> = {
  opening: 'default',
  in: 'success',
  out: 'primary',
  stocktake: 'info',
  waste: 'error',
  return: 'warning',
  purchase: 'success',
  purchase_return: 'warning',
  production: 'primary',
};

export const optionText = (o: AttributeOption, attr: Pick<CategoryAttribute, 'kind' | 'unitLabel'>) => {
  if (attr.kind === 'measure') return `${o.value} ${attr.unitLabel ?? ''}`.trim();
  if (attr.kind === 'size') return `${o.label ? `${o.label} ` : ''}${ltrDimensions(o.width, o.height)}`;
  return o.label ?? '';
};

/**
 * Wrap "70×100" in a Unicode LTR isolate so RTL text does not flip it to "100×70".
 * Printers always read sheet sizes left-to-right.
 */
export const ltrDimensions = (width: number | null, height: number | null) => `\u2066${width}×${height}\u2069`;
