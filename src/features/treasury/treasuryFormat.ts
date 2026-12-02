import type { CashMovementKind } from '../../types/treasury';

export const KIND_COLOR: Record<CashMovementKind, 'default' | 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info'> = {
  opening: 'default',
  customer_payment: 'success',
  supplier_payment: 'primary',
  expense: 'error',
  income: 'success',
  salary: 'secondary',
  advance: 'warning',
  transfer_in: 'info',
  transfer_out: 'info',
  cash_difference: 'error',
};
