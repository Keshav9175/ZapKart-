import { CircleHelp, MapPin, MessageSquareText, Package, User } from 'lucide-react';
import type { Account } from '@/data/account';
import type { AccountLink } from '@/zapkart';

/** Pages under the person icon. */
export const menuLinks = (account?: Account): AccountLink[] => [
  { to: '/account/orders', label: 'Your orders', icon: Package, badge: account?.orders.some((o) => o.status === 'out_for_delivery') ? 'On the way' : undefined },
  { to: '/account/requests', label: 'Support requests', icon: MessageSquareText },
  { to: '/account/addresses', label: 'Saved addresses', icon: MapPin },
  { to: '/help', label: 'Help', icon: CircleHelp },
];

/** The same pages with Profile first, for the menu on the account pages. */
export const accountLinks = (account?: Account): AccountLink[] => [{ to: '/account/profile', label: 'Profile', icon: User }, ...menuLinks(account)];
