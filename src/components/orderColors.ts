import type { Department, OrderStatus } from '../types/domain';

export const ORDER_STATUS_COLORS: Record<OrderStatus, string> = {
  received: '#6B6280',
  designing: '#2F7FD8',
  proof: '#8E44AD',
  approved: '#0E9AA7',
  printing: '#F47B20',
  finishing: '#C2185B',
  ready: '#1E9E6A',
  delivered: '#4B5563',
  cancelled: '#D64545',
};

export const DEPARTMENT_COLORS: Record<Department, string> = {
  offset: '#411957',
  banner: '#E05A1C',
  photocopy: '#2F7FD8',
};
