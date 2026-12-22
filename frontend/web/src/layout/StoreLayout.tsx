import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { categories } from '@/data/shop';
import { useAccount } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { AccountButton, CartButton, CategoryNav, LocationButton, MobileCartBar, plural, rupees, StoreFooter, StoreHeader, whenOpen } from '@/zapkart';
import { menuLinks } from './account-links';
import { ShopDialogs } from './ShopDialogs';
import { ShopSearch } from './ShopSearch';

const footerColumns = [
  { title: 'Food', links: categories.slice(0, 4).map((c) => ({ label: c.name, to: `/category/${c.id}` })) },
  { title: 'More aisles', links: categories.slice(4, 10).map((c) => ({ label: c.name, to: `/category/${c.id}` })) },
  { title: 'Help', links: [{ label: 'Delivery areas', to: '/help/areas' }, { label: 'Returns and refunds', to: '/help/refunds' }, { label: 'Contact us', to: '/help/contact' }] },
];

/** Everything around a page: header, footer, cart drawer and location picker. */
export function StoreLayout() {
  const shop = useShop();
  const { pathname } = useLocation();
  const { bill, store, location } = shop;
  const { account, openLogIn, logOut } = useAccount();
  const navigate = useNavigate();
  const user = account?.user;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-[2000] focus:rounded-card focus:bg-surface focus:px-4 focus:py-2">Skip to content</a>
      <StoreHeader
        linkAs={Link}
        location={
          <LocationButton
            label={location.label}
            address={location.line}
            etaMinutes={store.etaMinutes}
            closedNote={store.open ? undefined : store.paused ? whenOpen(store) : `Opens ${store.opensAt}`}
            onClick={shop.openLocation}
          />
        }
        search={<ShopSearch />}
        account={<AccountButton user={user} links={menuLinks(account)} onOpen={navigate} onLogIn={() => openLogIn()} onLogOut={logOut} />}
        cart={<CartButton count={bill.count} total={bill.itemTotal} onClick={shop.openCart} />}
        nav={<CategoryNav categories={categories} linkAs={NavLink} hrefFor={(c) => `/category/${c.id}`} />}
      />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <StoreFooter
        linkAs={Link}
        tagline="Groceries from a store near you, in about ten minutes."
        columns={footerColumns}
        note="ZapKart is a portfolio project, not a real shop. Nothing is charged or delivered."
      />
      {bill.count > 0 && <div className="h-20 bg-surface md:hidden" />}

      <p className="sr-only" aria-live="polite">{bill.count > 0 ? `Cart: ${plural(bill.count, 'item')}, ${rupees(bill.itemTotal)}` : ''}</p>
      <MobileCartBar
        count={bill.count}
        total={bill.itemTotal}
        note={bill.toFreeDelivery > 0 ? `${rupees(bill.toFreeDelivery)} more for free delivery` : 'You have free delivery'}
        onOpen={shop.openCart}
      />
      <ShopDialogs />
    </div>
  );
}
