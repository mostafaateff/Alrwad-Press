import type { ReactNode } from 'react';
import { Button, Paper, Stack, Typography } from '@mui/material';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import ConstructionRounded from '@mui/icons-material/ConstructionRounded';
import { useTranslation } from 'react-i18next';

interface StateBoxProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

function StateBox({ icon, title, description, action }: StateBoxProps) {
  return (
    <Paper variant="outlined" sx={{ py: 6, px: 3, borderRadius: 4 }}>
      <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center' }}>
        {icon}
        <Typography variant="h6">{title}</Typography>
        {description && (
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        )}
        {action}
      </Stack>
    </Paper>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <StateBox
      icon={<ErrorOutlineRounded color="error" sx={{ fontSize: 48 }} />}
      title={t('common.loadError')}
      action={
        onRetry && (
          <Button variant="outlined" onClick={onRetry}>
            {t('common.retry')}
          </Button>
        )
      }
    />
  );
}

export function ComingSoon({ title }: { title: string }) {
  const { t } = useTranslation();
  return (
    <StateBox
      icon={<ConstructionRounded color="secondary" sx={{ fontSize: 56 }} />}
      title={`${title} — ${t('common.comingSoon')}`}
      description={t('common.comingSoonHint')}
    />
  );
}
