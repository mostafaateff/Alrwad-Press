import type { ProductionOrder, ProductionStatus, ProductionType } from '../../types/production';
import { PRODUCTION_FLOW } from '../../types/production';

export const STATUS_COLOR: Record<ProductionStatus, string> = {
  new: '#6B6280',
  printing: '#F47B20',
  finishing: '#2F7FD8',
  done: '#1E9E6A',
  cancelled: '#D64545',
};

export const TYPE_COLOR: Record<ProductionType, string> = {
  offset: '#411957',
  banner: '#E05A1C',
  photocopy: '#2F7FD8',
};

export const nextStatus = (s: ProductionStatus): ProductionStatus | null => {
  const i = PRODUCTION_FLOW.indexOf(s);
  return i >= 0 && i < PRODUCTION_FLOW.length - 1 ? PRODUCTION_FLOW[i + 1] : null;
};

export const prevStatus = (s: ProductionStatus): ProductionStatus | null => {
  const i = PRODUCTION_FLOW.indexOf(s);
  return i > 0 && s !== 'done' ? PRODUCTION_FLOW[i - 1] : null;
};

/** One-line summary of what the job is, for cards. */
export const specsSummary = (o: ProductionOrder): string => {
  const s = o.specs;
  if (s.type === 'offset') {
    const o2 = s.offset;
    return [`${o2.quantity} نسخة`, o2.colors, o2.sides === 'two' ? 'وش وضهر' : 'وش', o2.printWidth && o2.printHeight ? `⁦${o2.printWidth}×${o2.printHeight}⁩` : null]
      .filter(Boolean)
      .join(' · ');
  }
  if (s.type === 'banner') return `${s.banner.pieces} قطعة · ⁦${s.banner.pieceWidth}×${s.banner.pieceLength}⁩ م`;
  return `${s.photocopy.copies} نسخة · ${s.photocopy.size} · ${s.photocopy.color ? 'ألوان' : 'أبيض وأسود'}`;
};
