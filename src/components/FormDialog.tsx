import type { ReactNode } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';

interface FormDialogProps {
  open: boolean;
  title: string;
  subtitle?: string;
  saving: boolean;
  submitLabel: string;
  submitColor?: 'primary' | 'secondary' | 'error' | 'warning' | 'success';
  rootError?: string;
  maxWidth?: 'xs' | 'sm' | 'md';
  onClose: () => void;
  onSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>;
  children: ReactNode;
}

/** Standard form dialog: full-screen on phones, disabled close while saving, root error banner. */
export function FormDialog({
  open,
  title,
  subtitle,
  saving,
  submitLabel,
  submitColor = 'primary',
  rootError,
  maxWidth = 'sm',
  onClose,
  onSubmit,
  children,
}: FormDialogProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  return (
    <Dialog open={open} onClose={() => !saving && onClose()} fullScreen={fullScreen} maxWidth={maxWidth} fullWidth>
      <Box component="form" onSubmit={onSubmit} noValidate>
        <DialogTitle sx={{ fontWeight: 700 }}>
          {title}
          {subtitle && (
            <Typography variant="body2" color="text.secondary">
              {subtitle}
            </Typography>
          )}
        </DialogTitle>
        <DialogContent dividers>
          {rootError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {rootError}
            </Alert>
          )}
          {children}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={onClose} color="inherit" disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="contained" color={submitColor} loading={saving}>
            {submitLabel}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
