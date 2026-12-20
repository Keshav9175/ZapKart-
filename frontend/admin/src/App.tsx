import { lazy, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createBrowserRouter, Navigate, Route, RouterProvider, Routes } from 'react-router';
import { Art, Button, EmptyState, PageLoader, ZapKartProvider } from '@/zapkart';
import { AppFrame } from '@admin/components/AppFrame';
import { Screen } from '@admin/components/Screen';
import { NotFound } from '@admin/components/States';
import { LinkWhileLoggedIn, Login } from '@admin/pages/Account';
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
import { getPublicSettings, getSettings, useFailure } from '@admin/api/access';
import { getAdminCatalog } from '@admin/api/catalog';
import { listPartners, listStock, listStores, toInventory } from '@admin/api/stores';
import { AuthProvider, SessionProvider, toRole, toStaff, useAuth, useSession } from '@admin/state/Session';

const Components = lazy(() => import('@admin/pages/Components'));

/** No answer from the API while checking the login. */
function CantReach({ onRetry }: { onRetry: () => void }) {
  return (
    <main id="main" className="mn-container py-16">
      <EmptyState
        art={<Art name="load-error" />}
        title="Can’t reach the ZapKart API"
        text="Check that the backend is running, then try again."
        actions={<Button variant="primary" size="lg" onClick={onRetry}>Try again</Button>}
      />
    </main>
  );
}

/**
 * After logging in: fees and order rules from the API replace the sample values, so every
 * screen that works out a bill uses the real ones. Managers get every setting, others the public ones.
 */
function SettingsSync() {
  const { replaceSettings } = useAdmin();
  const { can } = useSession();
  const all = can('settings.manage');
  useEffect(() => {
    let live = true;
    (all ? getSettings() : getPublicSettings()).then((s) => { if (live) replaceSettings(s); }).catch(() => undefined); // sample values stay if it fails
    return () => { live = false; };
  }, [all, replaceSettings]);
  return null;
}

/**
 * After logging in: the stores this person may see, and (if their role allows) the businesses, the stock
 * and the whole catalogue (drafts and archived products too). Pages wait for them, so nothing shows an
 * empty list for a moment.
 */
function StoresGate({ children }: { children: ReactNode }) {
  const { replaceStores, replacePartners, replaceInventory, replaceCatalog } = useAdmin();
  const { can } = useSession();
  const failed = useFailure();
  const owners = can('partners.view');
  const stock = can('inventory.view');
  const products = can('products.view');
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const load = useCallback(async () => {
    setState('loading');
    try {
      const [stores, partners, rows, catalog] = await Promise.all([listStores(), owners ? listPartners() : [], stock ? listStock() : [], products ? getAdminCatalog() : null]);
      replaceStores(stores);
      replacePartners(partners);
      replaceInventory(toInventory(rows, stores));
      if (catalog) replaceCatalog(catalog); // without products.view, the website's live products stay
      setState('ready');
    } catch (error) {
      if (failed(error)) setState('error'); // '' = the login ended, the login page takes over
    }
  }, [owners, stock, products, failed, replaceStores, replacePartners, replaceInventory, replaceCatalog]);
  useEffect(() => { void load(); }, [load]);
  if (state === 'loading') return <PageLoader scope="page" label="Loading stores and products" />;
  if (state === 'error') {
    return (
      <main id="main" className="mn-container py-16">
        <EmptyState art={<Art name="load-error" />} title="We couldn’t load the stores and products" text="Check that the backend is running, then try again." actions={<Button variant="primary" size="lg" onClick={() => void load()}>Try again</Button>} />
      </main>
    );
  }
  return children;
}

/** One app for everyone. Who is logged in (from the API) decides what it shows. */
function Pages() {
  const { status, me, check } = useAuth();
  // Rebuilt only when the API sends a new "me", so pages don't redraw for nothing
  const user = useMemo(() => (me ? toStaff(me) : null), [me]);
  const role = useMemo(() => (me ? toRole(me) : null), [me]);
  if (status === 'checking') return <PageLoader scope="page" label="Loading ZapKart Admin" />;
  if (status === 'offline') return <CantReach onRetry={check} />;
  if (!user || !role) return <Login />;
  return (
    <SessionProvider user={user} role={role}>
      <SettingsSync />
      <StoresGate>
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
          <Route path="set-password" element={<LinkWhileLoggedIn />} />
          <Route path="reset-password" element={<LinkWhileLoggedIn />} />
          <Route path="forgot" element={<LinkWhileLoggedIn />} />
          <Route path="*" element={<Screen title="Page not found"><NotFound /></Screen>} />
        </Route>
      </Routes>
      </StoresGate>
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
