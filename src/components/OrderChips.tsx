import { Chip, Stack } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import type { Department, OrderStatus } from '../types/domain';
import { DEPARTMENT_COLORS, ORDER_STATUS_COLORS } from './orderColors';

const softChipSx = (color: string) => ({
  bgcolor: alpha(color, 0.1),
  color,
  border: `1px solid ${alpha(color, 0.2)}`,
});

export function OrderStatusChip({ status }: { status: OrderStatus }) {
  const { t } = useTranslation();
  return <Chip size="small" label={t(`orderStatus.${status}`)} sx={softChipSx(ORDER_STATUS_COLORS[status])} />;
}

export function DepartmentChips({ departments }: { departments: Department[] }) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={0.5}>
      {departments.map((dep) => (
        <Chip key={dep} size="small" variant="outlined" label={t(`department.${dep}`)} sx={softChipSx(DEPARTMENT_COLORS[dep])} />
      ))}
    </Stack>
  );
}
