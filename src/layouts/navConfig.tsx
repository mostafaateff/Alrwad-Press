import type { ReactNode } from 'react';
import DashboardRounded from '@mui/icons-material/DashboardRounded';
import AssignmentRounded from '@mui/icons-material/AssignmentRounded';
import PrecisionManufacturingRounded from '@mui/icons-material/PrecisionManufacturingRounded';
import PeopleAltRounded from '@mui/icons-material/PeopleAltRounded';
import AccountBalanceWalletRounded from '@mui/icons-material/AccountBalanceWalletRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import LocalShippingRounded from '@mui/icons-material/LocalShippingRounded';
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded';
import BadgeRounded from '@mui/icons-material/BadgeRounded';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';

export interface NavItem {
  /** i18n key under `nav.` */
  key: string;
  path: string;
  icon: ReactNode;
  /** Ready screens are clickable; others show a "coming soon" page. */
  ready: boolean;
  /** Extra path prefixes that should highlight this item (e.g. purchases under suppliers). */
  alsoActiveOn?: string[];
}

export interface NavSection {
  key: string;
  items: NavItem[];
}

export const navSections: NavSection[] = [
  {
    key: 'main',
    items: [{ key: 'dashboard', path: '/', icon: <DashboardRounded />, ready: true }],
  },
  {
    key: 'operations',
    items: [
      { key: 'orders', path: '/orders', icon: <AssignmentRounded />, ready: false },
      { key: 'productionOrders', path: '/production-orders', icon: <PrecisionManufacturingRounded />, ready: true },
      { key: 'customers', path: '/customers', icon: <PeopleAltRounded />, ready: true },
    ],
  },
  {
    key: 'finance',
    items: [
      { key: 'treasury', path: '/treasury', icon: <AccountBalanceWalletRounded />, ready: true },
      { key: 'expenses', path: '/expenses', icon: <ReceiptLongRounded />, ready: true },
      { key: 'suppliers', path: '/suppliers', icon: <LocalShippingRounded />, ready: true, alsoActiveOn: ['/purchases'] },
    ],
  },
  {
    key: 'management',
    items: [
      { key: 'inventory', path: '/inventory', icon: <Inventory2Rounded />, ready: true },
      { key: 'employees', path: '/employees', icon: <BadgeRounded />, ready: true },
      { key: 'reports', path: '/reports', icon: <InsightsRounded />, ready: false },
      { key: 'settings', path: '/settings', icon: <SettingsRounded />, ready: false },
    ],
  },
];

export const allNavItems = navSections.flatMap((s) => s.items);
