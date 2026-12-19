import { Warehouse, ChartColumn, Headset, House, History, LayoutList, ReceiptText, Settings, ShoppingBasket, Store, TicketPercent, UserCog, Users, Wallet } from 'lucide-react';
import type { IconType } from '@/zapkart';
import type { Permission, Scope } from './permissions';

export type NavCount = 'orders' | 'stock' | 'tickets';

export interface NavEntry {
  to: string;
  label: string;
  /** Label when the person works at one store. */
  storeLabel?: string;
  icon: IconType;
  /** Hidden without this permission. */
  needs?: Permission;
  count?: NavCount;
}

export interface NavSection {
  id: string;
  title?: string;
  items: NavEntry[];
}

/** The whole product. Each person only sees the entries their role allows. */
export const navigation: NavSection[] = [
  { id: 'home', items: [{ to: '/', label: 'Home', icon: House }] },
  {
    id: 'operations', title: 'Operations', items: [
      { to: '/orders', label: 'Orders', icon: ReceiptText, needs: 'orders.view', count: 'orders' },
      { to: '/inventory', label: 'Inventory', icon: Warehouse, needs: 'inventory.view', count: 'stock' },
      { to: '/support', label: 'Support', icon: Headset, needs: 'tickets.view', count: 'tickets' },
    ],
  },
  {
    id: 'catalog', title: 'Catalog', items: [
      { to: '/products', label: 'Products', icon: ShoppingBasket, needs: 'products.view' },
      { to: '/categories', label: 'Categories', icon: LayoutList, needs: 'categories.edit' },
      { to: '/offers', label: 'Offers', icon: TicketPercent, needs: 'offers.view' },
    ],
  },
  {
    id: 'people', title: 'People', items: [
      { to: '/stores', label: 'Stores', storeLabel: 'My store', icon: Store, needs: 'stores.view' },
      { to: '/shoppers', label: 'Shoppers', icon: Users, needs: 'customers.view' },
      { to: '/staff', label: 'Staff', storeLabel: 'My team', icon: UserCog, needs: 'staff.view' },
    ],
  },
  {
    id: 'insights', title: 'Money and reports', items: [
      { to: '/payouts', label: 'Payouts', storeLabel: 'My payouts', icon: Wallet, needs: 'payouts.view' },
      { to: '/reports', label: 'Reports', icon: ChartColumn, needs: 'reports.view' },
      { to: '/activity', label: 'Activity log', icon: History, needs: 'activity.view' },
    ],
  },
  { id: 'settings', items: [{ to: '/settings', label: 'Settings', icon: Settings }] },
];

export const visibleNavigation = (permissions: readonly Permission[]) =>
  navigation
    .map((s) => ({ ...s, items: s.items.filter((i) => !i.needs || permissions.includes(i.needs)) }))
    .filter((s) => s.items.length > 0);

export const navLabel = (entry: NavEntry, scope: Scope) => (scope === 'store' && entry.storeLabel ? entry.storeLabel : entry.label);
