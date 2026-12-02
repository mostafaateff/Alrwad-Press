/**
 * Inventory domain types — a fully configurable warehouse.
 *
 * Category  → defines which attributes describe its items and how stock is tracked.
 * Attribute → a list of options the user manages (paper type, grammage, sheet size, roll width...).
 * Item      → one concrete combination of options, e.g. "كوشيه 300 جرام سليم 70×100".
 * Stock is always stored in the item's BASE unit (sheet, meter, kilo); other units are conversions.
 */
import type { ID } from './domain';

export type TrackingMode = 'quantity' | 'roll';

/** list = plain label · measure = number + unit label (جرام، سم) · size = width × height in cm */
export type AttributeKind = 'list' | 'measure' | 'size';

export interface Unit {
  id: ID;
  name: string;
  /** Allowed decimal places when this unit is the base unit (فرخ 0, متر 2, كيلو 3). */
  decimals: number;
  isActive: boolean;
  /** Items/categories referencing this unit. Used units can be deactivated, never deleted. */
  usageCount: number;
}

export interface AttributeOption {
  id: ID;
  attributeId: ID;
  /** list: required · size: optional name (سليم، جاير) · measure: unused */
  label: string | null;
  /** measure only */
  value: number | null;
  /** size only, cm */
  width: number | null;
  height: number | null;
  isActive: boolean;
  usageCount: number;
}

export interface CategoryAttribute {
  id: ID;
  categoryId: ID;
  name: string;
  kind: AttributeKind;
  /** measure only: جرام، سم، ميكرون */
  unitLabel: string | null;
  sortOrder: number;
  isActive: boolean;
  options: AttributeOption[];
}

export interface UnitConversion {
  unitId: ID;
  /** How many base units are in one of this unit (رزمة = 500 فرخ). */
  factor: number;
}

export interface InventoryCategory {
  id: ID;
  name: string;
  trackingMode: TrackingMode;
  baseUnitId: ID;
  /** Pre-filled on new items; each item can override its own factors. */
  defaultConversions: UnitConversion[];
  isActive: boolean;
  itemsCount: number;
  attributes: CategoryAttribute[];
}

export interface ItemConversion extends UnitConversion {
  unitName: string;
}

export interface InventoryItem {
  id: ID;
  categoryId: ID;
  categoryName: string;
  trackingMode: TrackingMode;
  /** Generated from the selected options in attribute order. */
  name: string;
  optionIds: ID[];
  baseUnitId: ID;
  baseUnitName: string;
  baseUnitDecimals: number;
  conversions: ItemConversion[];
  /** Optional low-stock alert threshold in base units. */
  minStock: number | null;
  isActive: boolean;
  /** Base units. May go negative (allowed with a warning) until a receipt is recorded. */
  stock: number;
  openRolls: number;
  lastMovementAt: string | null;
  createdAt: string;
}

export type RollStatus = 'open' | 'closed';

export interface Roll {
  id: ID;
  itemId: ID;
  code: string;
  initialLength: number;
  remaining: number;
  status: RollStatus;
  receivedAt: string;
  closedAt: string | null;
}

export type MovementType = 'opening' | 'in' | 'out' | 'stocktake' | 'waste' | 'return' | 'purchase' | 'purchase_return' | 'production';

export interface StockMovement {
  id: ID;
  itemId: ID;
  rollId: ID | null;
  rollCode: string | null;
  type: MovementType;
  /** Signed, in base units. */
  quantity: number;
  /** What the user typed, for display ("3 رزمة"). */
  enteredQuantity: number;
  enteredUnitName: string;
  date: string;
  note: string | null;
  reference: string | null;
  /** Purchase cost per BASE unit, when known (purchases). Used later for job costing. */
  unitCost?: number | null;
  balanceAfter: number;
  createdBy: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------- inputs

export interface UnitInput {
  name: string;
  decimals: number;
}

export interface CategoryInput {
  name: string;
  trackingMode: TrackingMode;
  baseUnitId: ID;
  defaultConversions: UnitConversion[];
}

export interface AttributeInput {
  name: string;
  kind: AttributeKind;
  unitLabel: string | null;
}

export interface OptionInput {
  label: string | null;
  value: number | null;
  width: number | null;
  height: number | null;
}

export interface CreateItemInput {
  categoryId: ID;
  optionIds: ID[];
  conversions: UnitConversion[];
  minStock: number | null;
  /** quantity items */
  opening: { quantity: number; unitId: ID } | null;
  /** roll items */
  openingRolls: { count: number; length: number } | null;
}

export interface UpdateItemInput {
  conversions: UnitConversion[];
  minStock: number | null;
}

export type ManualMovementType = 'in' | 'out' | 'stocktake' | 'waste';

export interface QuantityMovementInput {
  itemId: ID;
  type: ManualMovementType;
  /** For stocktake this is the counted total, not a difference. */
  quantity: number;
  unitId: ID;
  date: string;
  note: string | null;
}

export interface AddRollsInput {
  itemId: ID;
  count: number;
  length: number;
  date: string;
  note: string | null;
}

export interface IssueFromRollsInput {
  itemId: ID;
  type: 'out' | 'waste';
  lines: { rollId: ID; length: number }[];
  date: string;
  note: string | null;
}

export interface CloseRollInput {
  rollId: ID;
  note: string | null;
}
