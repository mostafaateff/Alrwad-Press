import { alpha, createTheme } from '@mui/material/styles';
import { arEG } from '@mui/material/locale';
import { arSD } from '@mui/x-data-grid/locales';
import { brand } from './brand';

const fontFamily = ['Cairo', 'system-ui', 'Segoe UI', 'Tahoma', 'sans-serif'].join(',');

export const theme = createTheme(
  {
    direction: 'rtl',
    palette: {
      mode: 'light',
      primary: {
        light: brand.purple[400],
        main: brand.purple[700],
        dark: brand.purple[900],
        contrastText: '#FFFFFF',
      },
      secondary: {
        light: brand.orange.light,
        main: brand.orange.main,
        dark: brand.orange.dark,
        contrastText: '#FFFFFF',
      },
      success: { main: '#1E9E6A' },
      warning: { main: '#E8A317' },
      error: { main: '#D64545' },
      info: { main: '#2F7FD8' },
      background: {
        default: brand.surface.background,
        paper: brand.surface.paper,
      },
      text: {
        primary: brand.text.primary,
        secondary: brand.text.secondary,
      },
      divider: brand.surface.border,
    },
    shape: { borderRadius: 12 },
    typography: {
      fontFamily,
      h4: { fontWeight: 700, fontSize: '1.6rem' },
      h5: { fontWeight: 700, fontSize: '1.3rem' },
      h6: { fontWeight: 700, fontSize: '1.05rem' },
      subtitle1: { fontWeight: 600 },
      subtitle2: { fontWeight: 600 },
      button: { fontWeight: 600, textTransform: 'none' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: { backgroundColor: brand.surface.background },
          // Western digits read better for money and phone numbers in Egyptian business use.
          '*': { fontVariantNumeric: 'tabular-nums' },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { borderRadius: 10, paddingInline: 18 } },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          outlined: { borderColor: brand.surface.border },
        },
      },
      MuiCard: {
        defaultProps: { variant: 'outlined' },
        styleOverrides: { root: { borderRadius: 16 } },
      },
      MuiChip: {
        styleOverrides: { root: { fontWeight: 600, borderRadius: 8 } },
      },
      MuiTextField: {
        defaultProps: { size: 'small' },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            '&.Mui-selected': {
              backgroundColor: alpha('#FFFFFF', 0.12),
              '&:hover': { backgroundColor: alpha('#FFFFFF', 0.16) },
            },
          },
        },
      },
    },
  },
  arEG,
  arSD,
);
