/**
 * Production (work) orders — internal sheets for the shop floor.
 * They carry no prices; their job is to issue materials from the warehouse and track progress.
 */
import type { ID } from './domain';
import type { TrackingMode } from './inventory';

export type ProductionType = 'offset' | 'banner' | 'photocopy';

export type ProductionStatus = 'new' | 'printing' | 'finishing' | 'done' | 'cancelled';

export const PRODUCTION_FLOW: ProductionStatus[] = ['new', 'printing', 'finishing', 'done'];

export interface Machine {
  id: ID;
  name: string;
  type: ProductionType;
  isActive: boolean;
  usageCount: number;
}

export interface FinishingOperation {
  id: ID;
  name: string;
  type: ProductionType;
  isActive: boolean;
  usageCount: number;
}

export interface ProductionSettings {
  /** The number the next order will get. */
  nextNumber: number;
  /** Zero-padding width, e.g. 6 → 010258. */
  numberWidth: number;
}

export interface OffsetSpecs {
  colors: string;
  sides: 'one' | 'two';
  printWidth: number | null;
  printHeight: number | null;
  quantity: number;
  cutWidth: number | null;
  cutHeight: number | null;
  perSheet: number | null;
  plates: 'new' | 'old';
  platesNote: string | null;
}

export interface BannerSpecs {
  pieceWidth: number;
  pieceLength: number;
  pieces: number;
}

export interface PhotocopySpecs {
  copies: number;
  size: string;
  color: boolean;
  sides: 'one' | 'two';
}

export type ProductionSpecs =
  | { type: 'offset'; offset: OffsetSpecs }
  | { type: 'banner'; banner: BannerSpecs }
  | { type: 'photocopy'; photocopy: PhotocopySpecs };

export interface ProductionMaterial {
  id: ID;
  itemId: ID;
  itemName: string;
  trackingMode: TrackingMode;
  /** As entered (e.g. 2 رزمة). For roll lines: meters. */
  quantity: number;
  unitName: string;
  /** Issued in base units. */
  baseQuantity: number;
  baseUnitName: string;
  rollId: ID | null;
  rollCode: string | null;
  /** Filled on completion (base units). */
  actualUsed: number | null;
  wasted: number | null;
  /** true when added after the order was created. */
  extra: boolean;
}

export interface ProductionOperationLine {
  operationId: ID;
  name: string;
  note: string | null;
}

export interface StatusChange {
  status: ProductionStatus;
  at: string;
  by: string;
}

export interface ProductionOrder {
  id: ID;
  number: string;
  type: ProductionType;
  jobName: string;
  customerName: string | null;
  /** Optional link to the customer order — used for job costing later. */
  orderId: ID | null;
  orderNumber: string | null;
  date: string;
  machineId: ID | null;
  machineName: string | null;
  status: ProductionStatus;
  specs: ProductionSpecs;
  materials: ProductionMaterial[];
  operations: ProductionOperationLine[];
  finalNote: string | null;
  notes: string | null;
  history: StatusChange[];
  createdBy: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------- inputs

export interface MaterialInput {
  itemId: ID;
  /** quantity items */
  quantity: number;
  unitId: ID | null;
  /** roll items: meters taken from this roll */
  rollId: ID | null;
}

export interface ProductionOrderInput {
  type: ProductionType;
  jobName: string;
  customerName: string | null;
  orderId?: ID | null;
  date: string;
  machineId: ID | null;
  specs: ProductionSpecs;
  materials: MaterialInput[];
  operations: { operationId: ID; note: string | null }[];
  finalNote: string | null;
  notes: string | null;
}

export interface CompletionLineInput {
  materialId: ID;
  /** Base units actually consumed (including spoiled). */
  actualUsed: number;
  /** Of which spoiled — for waste reports. */
  wasted: number;
}

export interface CompleteInput {
  orderId: ID;
  lines: CompletionLineInput[];
  note: string | null;
}
