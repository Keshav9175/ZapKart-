import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { ZapKartProvider } from '@/zapkart';
import { CheckoutLayout } from './layout/CheckoutLayout';
import { StoreLayout } from './layout/StoreLayout';
import { CategoryPage } from './pages/CategoryPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OrderPlacedPage } from './pages/OrderPlacedPage';
import { ProductPage } from './pages/ProductPage';
import { SearchPage } from './pages/SearchPage';
import { AccountFrame, AccountHome } from './pages/account/AccountFrame';
import { AddressesPage } from './pages/account/AddressesPage';
import { GetHelpPage } from './pages/account/GetHelpPage';
import { OrderPage } from './pages/account/OrderPage';
import { OrdersPage } from './pages/account/OrdersPage';
import { ProfilePage } from './pages/account/ProfilePage';
import { RequestPage } from './pages/account/RequestPage';
import { RequestsPage } from './pages/account/RequestsPage';
import { AreasPage } from './pages/help/AreasPage';
import { ContactPage } from './pages/help/ContactPage';
import { HelpFrame } from './pages/help/HelpFrame';
import { HelpPage } from './pages/help/HelpPage';
import { RefundsPage } from './pages/help/RefundsPage';
import { AccountProvider } from './state/AccountProvider';
import { ShopProvider } from './state/ShopProvider';

// The design's parts with sample data: only while developing, never on the live site
const PreviewPage = import.meta.env.DEV && lazy(() => import('./pages/PreviewPage').then((m) => ({ default: m.PreviewPage })));

export default function App() {
  return (
    <ZapKartProvider defaultTheme="light">
      <ShopProvider>
        <BrowserRouter>
          <AccountProvider>
          <Routes>
            <Route element={<StoreLayout />}>
              <Route index element={<HomePage />} />
              <Route path="category/:id" element={<CategoryPage />} />
              <Route path="search" element={<SearchPage />} />
              <Route path="product/:id" element={<ProductPage />} />
              <Route path="account" element={<AccountFrame />}>
                <Route index element={<AccountHome />} />
                <Route path="profile" element={<ProfilePage />} />
                <Route path="addresses" element={<AddressesPage />} />
                <Route path="orders" element={<OrdersPage />} />
                <Route path="orders/:id" element={<OrderPage />} />
                <Route path="orders/:id/help" element={<GetHelpPage />} />
                <Route path="requests" element={<RequestsPage />} />
                <Route path="requests/:id" element={<RequestPage />} />
              </Route>
              <Route path="help" element={<HelpFrame />}>
                <Route index element={<HelpPage />} />
                <Route path="areas" element={<AreasPage />} />
                <Route path="refunds" element={<RefundsPage />} />
                <Route path="contact" element={<ContactPage />} />
              </Route>
              <Route path="order-placed/:id" element={<OrderPlacedPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
            <Route path="login" element={<LoginPage mode="login" />} />
            <Route path="signup" element={<LoginPage mode="signup" />} />
            <Route element={<CheckoutLayout />}><Route path="checkout" element={<CheckoutPage />} /></Route>
            {PreviewPage && <Route path="/preview" element={<Suspense fallback={null}><PreviewPage /></Suspense>} />}
          </Routes>
          </AccountProvider>
        </BrowserRouter>
      </ShopProvider>
    </ZapKartProvider>
  );
}
