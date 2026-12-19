import { lazy } from 'react';
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes } from 'react-router';
import { ZapKartProvider } from '@/zapkart';
import { AppFrame } from '@admin/components/AppFrame';
import { Screen } from '@admin/components/Screen';
import { NotFound } from '@admin/components/States';
import { Login } from '@admin/pages/Account';
import { AppCrash } from '@admin/components/Crash';
import Home from '@admin/pages/Home';
import Inventory from '@admin/pages/Inventory';
import { ActivityLog, Reports } from '@admin/pages/Insights';
import Orders, { OrderDetail } from '@admin/pages/Orders';
import Offers, { OfferDetail, OfferEdit } from '@admin/pages/Offers';
import Payouts, { PayoutDetail } from '@admin/pages/Payouts';
import StoreNew from '@admin/pages/StoreNew';
import Support from '@admin/pages/Support';
import SupportNew from '@admin/pages/SupportNew';
import SupportTicket from '@admin/pages/SupportTicket';
import { Shoppers, Staff } from '@admin/pages/People';
import Categories from '@admin/pages/Categories';
import Products, { ProductEdit } from '@admin/pages/Products';
import { RoleEdit } from '@admin/pages/Roles';
import { Settings } from '@admin/pages/Settings';
import Stores, { StoreDetail } from '@admin/pages/Stores';
import { AdminDataProvider, useAdmin } from '@admin/state/AdminData';
import { AuthProvider, SessionProvider, useAuth } from '@admin/state/Session';

const Components = lazy(() => import('@admin/pages/Components'));

/** One app for everyone. Who is logged in decides what it shows. */
function Pages() {
  const { staff, roles } = useAdmin();
  const { userId } = useAuth();
  const user = staff.find((s) => s.id === userId && s.status === 'active');
  const role = roles.find((r) => r.id === user?.roleId);
  if (!user || !role) return <Login />;
  return (
    <SessionProvider user={user} role={role}>
      <Routes>
        <Route element={<AppFrame />}>
          <Route index element={<Home />} />
          <Route path="orders" element={<Orders />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="support" element={<Support />} />
          <Route path="support/new" element={<SupportNew />} />
          <Route path="support/:id" element={<SupportTicket />} />
          <Route path="stores" element={<Stores />} />
          <Route path="stores/new" element={<StoreNew />} />
          <Route path="stores/:id" element={<StoreDetail />} />
          <Route path="products" element={<Products />} />
          <Route path="products/new" element={<ProductEdit />} />
          <Route path="products/:id" element={<ProductEdit />} />
          <Route path="categories" element={<Categories />} />
          <Route path="offers" element={<Offers />} />
          <Route path="offers/new" element={<OfferEdit />} />
          <Route path="offers/:id" element={<OfferDetail />} />
          <Route path="offers/:id/edit" element={<OfferEdit />} />
          <Route path="payouts" element={<Payouts />} />
          <Route path="payouts/:id" element={<PayoutDetail />} />
          <Route path="partners/*" element={<Navigate to="/stores" replace />} />
          <Route path="shoppers" element={<Shoppers />} />
          <Route path="staff" element={<Staff />} />
          <Route path="roles/*" element={<Navigate to="/settings/roles" replace />} />
          <Route path="reports" element={<Reports />} />
          <Route path="activity" element={<ActivityLog />} />
          <Route path="settings/:section?" element={<Settings />} />
          <Route path="settings/roles/new" element={<RoleEdit />} />
          <Route path="settings/roles/:id" element={<RoleEdit />} />
          <Route path="profile" element={<Navigate to="/settings/profile" replace />} />
          <Route path="*" element={<Screen title="Page not found"><NotFound /></Screen>} />
        </Route>
      </Routes>
    </SessionProvider>
  );
}

const router = createBrowserRouter([{ errorElement: <AppCrash />, children: [{ path: '/components', element: <Components /> }, { path: '*', element: <Pages /> }] }]);

export default function App() {
  return (
    <ZapKartProvider defaultTheme="light">
      <AdminDataProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </AdminDataProvider>
    </ZapKartProvider>
  );
}
