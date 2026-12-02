/**
 * Brand tokens sampled from the Alrowad Press logo.
 * Keep every brand color here so the whole system can be re-skinned from one file.
 */
export const brand = {
  purple: {
    50: '#F5F0F9',
    100: '#E8DCF1',
    200: '#CDB4E0',
    300: '#A983C8',
    400: '#7F4FA8',
    500: '#5E2A85',
    600: '#4B2160',
    700: '#411957',
    800: '#34074A',
    900: '#2E0444',
  },
  orange: {
    light: '#F8A15A',
    main: '#F47B20',
    dark: '#E05A1C',
    deep: '#F05E22',
  },
  surface: {
    background: '#F7F5FA',
    paper: '#FFFFFF',
    border: '#ECE6F2',
  },
  text: {
    primary: '#1F1430',
    secondary: '#6B6280',
  },
} as const;

export const brandGradient = `linear-gradient(160deg, ${brand.purple[700]} 0%, ${brand.purple[900]} 100%)`;
export const accentGradient = `linear-gradient(135deg, ${brand.orange.main} 0%, ${brand.orange.deep} 100%)`;
