import type { ReactNode } from 'react';
import { Avatar, Card, CardContent, Skeleton, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';

type Tone = 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info';

interface StatCardProps {
  label: string;
  value: string;
  icon: ReactNode;
  tone?: Tone;
  footer?: ReactNode;
  loading?: boolean;
}

export function StatCard({ label, value, icon, tone = 'primary', footer, loading }: StatCardProps) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Stack spacing={0.75} sx={{ minWidth: 0 }}>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
              {label}
            </Typography>
            {loading ? (
              <Skeleton width={120} height={36} />
            ) : (
              <Typography variant="h5" component="p" noWrap>
                {value}
              </Typography>
            )}
          </Stack>
          <Avatar
            variant="rounded"
            sx={(theme) => ({
              width: 44,
              height: 44,
              borderRadius: 3,
              bgcolor: alpha(theme.palette[tone].main, 0.1),
              color: theme.palette[tone].main,
            })}
          >
            {icon}
          </Avatar>
        </Stack>
        {footer && !loading && <Stack sx={{ mt: 1.5 }}>{footer}</Stack>}
      </CardContent>
    </Card>
  );
}
