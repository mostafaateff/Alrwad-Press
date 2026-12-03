import { Link as RouterLink, Outlet } from 'react-router-dom';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Drawer,
  GlobalStyles,
  IconButton,
  Stack,
  Toolbar,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import MenuRounded from '@mui/icons-material/MenuRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { setMobileNavOpen, useAppDispatch, useAppSelector } from '../app/store';
import { Sidebar } from './Sidebar';
import { Toaster } from '../components/Toaster';

// Anything marked .no-print is hidden on paper; .print-only shows only on paper.
const printStyles = (
  <GlobalStyles
    styles={{
      '.print-only': { display: 'none' },
      '@media print': {
        '.no-print': { display: 'none !important' },
        '.print-only': { display: 'block' },
        body: { backgroundColor: '#fff' },
        '@page': { size: 'A4', margin: '12mm' },
      },
    }}
  />
);

export const SIDEBAR_WIDTH = 268;

export function AppLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'));
  const mobileOpen = useAppSelector((s) => s.ui.mobileNavOpen);
  const dispatch = useAppDispatch();
  const closeMobile = () => dispatch(setMobileNavOpen(false));

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {printStyles}
      <Toaster />
      <Box component="aside" className="no-print" sx={{ width: { md: SIDEBAR_WIDTH }, flexShrink: { md: 0 } }}>
        {isDesktop ? (
          <Drawer
            variant="permanent"
            open
            slotProps={{ paper: { sx: { width: SIDEBAR_WIDTH, border: 0 } } }}
          >
            <Sidebar />
          </Drawer>
        ) : (
          <Drawer
            variant="temporary"
            open={mobileOpen}
            onClose={closeMobile}
            ModalProps={{ keepMounted: true }}
            slotProps={{ paper: { sx: { width: SIDEBAR_WIDTH, border: 0 } } }}
          >
            <Sidebar onNavigate={closeMobile} />
          </Drawer>
        )}
      </Box>

      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <AppBar
          position="sticky"
          className="no-print"
          color="inherit"
          elevation={0}
          sx={{ bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}
        >
          <Toolbar sx={{ gap: 1.5 }}>
            {!isDesktop && (
              <IconButton edge="start" onClick={() => dispatch(setMobileNavOpen(true))} aria-label="menu">
                <MenuRounded />
              </IconButton>
            )}
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1, fontWeight: 600 }}>
              {dayjs().format('dddd، D MMMM YYYY')}
            </Typography>
            <Button
              variant="contained"
              color="secondary"
              startIcon={<AddRounded />}
              component={RouterLink}
              to="/orders/new"
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            >
              {t('common.newOrder')}
            </Button>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Avatar sx={{ width: 36, height: 36, bgcolor: 'primary.main', fontSize: 15 }}>م</Avatar>
              <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                <Typography variant="body2" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                  مصطفى
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  مدير
                </Typography>
              </Box>
            </Stack>
          </Toolbar>
        </AppBar>

        <Box component="main" sx={{ flex: 1, p: { xs: 2, md: 3.5 }, maxWidth: 1440, width: '100%', mx: 'auto' }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
