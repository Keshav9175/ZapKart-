import { NavLink, Outlet } from 'react-router';
import { accountLinks } from '@/layout/account-links';
import { useAccount } from '@/state/account-context';
import { AccountLayout } from '@/zapkart';

/** Help works for everyone. Someone who is logged in keeps the account menu beside it. */
export function HelpFrame() {
  const { account, logOut } = useAccount();
  if (!account) return <div className="mn-container"><div className="mn-help-guest"><Outlet /></div></div>;
  return <AccountLayout links={accountLinks(account)} linkAs={NavLink} onLogOut={logOut}><Outlet /></AccountLayout>;
}
