import { Alert, Snackbar } from '@mui/material';
import { hideToast, useAppDispatch, useAppSelector } from '../app/store';

export function Toaster() {
  const toast = useAppSelector((s) => s.ui.toast);
  const dispatch = useAppDispatch();
  const close = () => dispatch(hideToast());

  return (
    <Snackbar
      key={toast?.id}
      open={Boolean(toast)}
      autoHideDuration={4000}
      onClose={(_, reason) => reason !== 'clickaway' && close()}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      {toast ? (
        <Alert onClose={close} severity={toast.severity} variant="filled" sx={{ fontWeight: 600 }}>
          {toast.message}
        </Alert>
      ) : undefined}
    </Snackbar>
  );
}
