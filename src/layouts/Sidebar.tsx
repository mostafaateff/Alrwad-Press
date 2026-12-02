import { NavLink, useLocation } from 'react-router-dom';
import {
  Avatar,
  Box,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Stack,
  Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { useTranslation } from 'react-i18next';
import { brand, brandGradient } from '../theme/brand';
import { navSections } from './navConfig';

interface SidebarProps {
  onNavigate?: () => void;
}

export function Sidebar({ onNavigate }: SidebarProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();

  const isActive = (path: string, also: string[] = []) =>
    path === '/' ? pathname === '/' : [path, ...also].some((p) => pathname.startsWith(p));

  return (
    <Box
      component="nav"
      aria-label={t('app.system')}
      sx={{ height: '100%', display: 'flex', flexDirection: 'column', background: brandGradient, color: '#fff' }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 2.5, py: 2.5 }}>
        <Avatar src="/logo.png" alt={t('app.name')} sx={{ width: 48, height: 48, border: `2px solid ${alpha('#fff', 0.85)}` }} />
        <Box>
          <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.3 }}>
            {t('app.name')}
          </Typography>
          <Typography variant="caption" sx={{ color: brand.orange.light, fontWeight: 600 }}>
            {t('app.tagline')}
          </Typography>
        </Box>
      </Stack>

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          px: 1.5,
          pb: 2,
          // Thin, brand-tinted scrollbar that only shows on hover/keyboard focus.
          scrollbarWidth: 'thin',
          scrollbarColor: 'transparent transparent',
          '&:hover, &:focus-within': { scrollbarColor: `${alpha('#fff', 0.25)} transparent` },
          '&::-webkit-scrollbar': { width: 6 },
          '&::-webkit-scrollbar-track': { background: 'transparent' },
          '&::-webkit-scrollbar-thumb': { background: 'transparent', borderRadius: 3 },
          '&:hover::-webkit-scrollbar-thumb, &:focus-within::-webkit-scrollbar-thumb': {
            background: alpha('#fff', 0.25),
          },
        }}
      >
        {navSections.map((section) => (
          <List
            key={section.key}
            dense
            subheader={
              <ListSubheader
                disableSticky
                sx={{ bgcolor: 'transparent', color: alpha('#fff', 0.5), fontWeight: 700, fontSize: 12, lineHeight: '32px', mt: 1 }}
              >
                {t(`nav.${section.key}`)}
              </ListSubheader>
            }
          >
            {section.items.map((item) => {
              const active = isActive(item.path, item.alsoActiveOn);
              return (
                <ListItemButton
                  key={item.key}
                  component={NavLink}
                  to={item.path}
                  selected={active}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  sx={{
                    mb: 0.5,
                    py: 1,
                    color: active ? '#fff' : alpha('#fff', 0.78),
                    position: 'relative',
                    '&:hover': { bgcolor: alpha('#fff', 0.08) },
                    '&.Mui-selected::before': {
                      content: '""',
                      position: 'absolute',
                      insetInlineStart: 0,
                      top: 8,
                      bottom: 8,
                      width: 4,
                      borderRadius: 4,
                      bgcolor: brand.orange.main,
                    },
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 38, color: active ? brand.orange.light : 'inherit' }}>{item.icon}</ListItemIcon>
                  <ListItemText
                    primary={t(`nav.${item.key}`)}
                    slotProps={{ primary: { sx: { fontWeight: active ? 700 : 500, fontSize: 14.5 } } }}
                  />
                  {!item.ready && (
                    <Box
                      component="span"
                      sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: alpha('#fff', 0.3) }}
                      aria-hidden
                    />
                  )}
                </ListItemButton>
              );
            })}
          </List>
        ))}
      </Box>
    </Box>
  );
}
