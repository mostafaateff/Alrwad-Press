import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { LinearProgress } from '@mui/material';
import { AppLayout } from '../layouts/AppLayout';
import { allNavItems } from '../layouts/navConfig';
import PlaceholderPage from '../features/placeholder/PlaceholderPage';

const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage'));
const CustomersPage = lazy(() => import('../features/customers/CustomersPage'));
const CustomerDetailsPage = lazy(() => import('../features/customers/CustomerDetailsPage'));
const InventoryPage = lazy(() => import('../features/inventory/InventoryPage'));
const InventorySettingsPage = lazy(() => import('../features/inventory/InventorySettingsPage'));
const ItemDetailsPage = lazy(() => import('../features/inventory/ItemDetailsPage'));
const SuppliersPage = lazy(() => import('../features/suppliers/SuppliersPage'));
const SupplierDetailsPage = lazy(() => import('../features/suppliers/SupplierDetailsPage'));
const PurchaseFormPage = lazy(() => import('../features/suppliers/PurchaseFormPage'));
const PurchaseViewPage = lazy(() => import('../features/suppliers/PurchaseViewPage'));
const TreasuryPage = lazy(() => import('../features/treasury/TreasuryPage'));
const ExpensesPage = lazy(() => import('../features/treasury/ExpensesPage'));
const EmployeesPage = lazy(() => import('../features/employees/EmployeesPage'));
const EmployeeDetailsPage = lazy(() => import('../features/employees/EmployeeDetailsPage'));
const ProductionBoardPage = lazy(() => import('../features/production/ProductionBoardPage'));
const ProductionFormPage = lazy(() => import('../features/production/ProductionFormPage'));
const ProductionOrderPage = lazy(() => import('../features/production/ProductionOrderPage'));
const ProductionSettingsPage = lazy(() => import('../features/production/ProductionSettingsPage'));
const OrdersPage = lazy(() => import('../features/orders/OrdersPage'));
const OrderFormPage = lazy(() => import('../features/orders/OrderFormPage'));
const OrderPage = lazy(() => import('../features/orders/OrderPage'));
const OrderSettingsPage = lazy(() => import('../features/orders/OrderSettingsPage'));
const ReceiptPage = lazy(() => import('../features/orders/ReceiptPage'));

const withSuspense = (node: ReactNode) => (
  <Suspense fallback={<LinearProgress color="secondary" />}>{node}</Suspense>
);

const placeholderRoutes = allNavItems
  .filter((item) => !item.ready)
  .map((item) => ({ path: item.path.slice(1), element: <PlaceholderPage navKey={item.key} /> }));

export const router = createBrowserRouter([
  // The receipt prints on its own page, without the app shell.
  { path: '/orders/:id/receipt', element: withSuspense(<ReceiptPage />) },
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: withSuspense(<DashboardPage />) },
      { path: 'customers', element: withSuspense(<CustomersPage />) },
      { path: 'customers/:id', element: withSuspense(<CustomerDetailsPage />) },
      { path: 'inventory', element: withSuspense(<InventoryPage />) },
      { path: 'inventory/settings', element: withSuspense(<InventorySettingsPage />) },
      { path: 'inventory/items/:id', element: withSuspense(<ItemDetailsPage />) },
      { path: 'suppliers', element: withSuspense(<SuppliersPage />) },
      { path: 'suppliers/:id', element: withSuspense(<SupplierDetailsPage />) },
      { path: 'purchases/new', element: withSuspense(<PurchaseFormPage />) },
      { path: 'purchases/:id', element: withSuspense(<PurchaseViewPage />) },
      { path: 'treasury', element: withSuspense(<TreasuryPage />) },
      { path: 'expenses', element: withSuspense(<ExpensesPage />) },
      { path: 'employees', element: withSuspense(<EmployeesPage />) },
      { path: 'employees/:id', element: withSuspense(<EmployeeDetailsPage />) },
      { path: 'production-orders', element: withSuspense(<ProductionBoardPage />) },
      { path: 'production-orders/new', element: withSuspense(<ProductionFormPage />) },
      { path: 'production-orders/settings', element: withSuspense(<ProductionSettingsPage />) },
      { path: 'production-orders/:id', element: withSuspense(<ProductionOrderPage />) },
      { path: 'orders', element: withSuspense(<OrdersPage />) },
      { path: 'orders/new', element: withSuspense(<OrderFormPage />) },
      { path: 'orders/settings', element: withSuspense(<OrderSettingsPage />) },
      { path: 'orders/:id', element: withSuspense(<OrderPage />) },
      { path: 'orders/:id/edit', element: withSuspense(<OrderFormPage />) },
      ...placeholderRoutes,
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);
