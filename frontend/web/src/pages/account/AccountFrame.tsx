import { useSyncExternalStore } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { accountLinks } from '@/layout/account-links';
import { logInPath, useAccount } from '@/state/account-context';
import { AccountLayout, AccountLinkList, AccountPage } from '@/zapkart';

/** Around every account page. A guest goes to log in first and then comes back to the page they wanted. */
export function AccountFrame() {
  const { account, leaving, logOut } = useAccount();
  const { pathname, search } = useLocation();
  if (leaving) return null;
  if (!account) return <Navigate to={logInPath('login', pathname + search)} replace />;
  return <AccountLayout links={accountLinks(account)} linkAs={NavLink} onLogOut={logOut}><Outlet /></AccountLayout>;
}

const wide = window.matchMedia('(min-width: 768px)');
const watchWide = (done: () => void) => {
  wide.addEventListener('change', done);
  return () => wide.removeEventListener('change', done);
};

/** /account: a list of links on phones. Wide screens already show that list, so they go to Profile. */
export function AccountHome() {
  const { account, logOut } = useAccount();
  const isWide = useSyncExternalStore(watchWide, () => wide.matches);
  if (isWide) return <Navigate to="/account/profile" replace />;
  return <AccountPage title="Account" linkAs={Link}><AccountLinkList links={accountLinks(account)} linkAs={Link} onLogOut={logOut} /></AccountPage>;
}
