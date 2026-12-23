/**
 * Who can do what. Every page, button and menu entry asks for one of these permissions,
 * so a role is only a name, a scope and a list.
 */
import {
  Warehouse, ChartColumn, Headset, History, LayoutGrid, PackageCheck, ReceiptText, TicketPercent, Wallet, Settings, ShieldCheck, ShoppingBasket, Store, Tags, UserCog, Users,
} from 'lucide-react';
import type { IconType } from '@/zapkart';

export interface PermissionInfo {
  id: string;
  label: string;
  description: string;
  /** Cannot work without this one. */
  needs?: Permission;
}

export interface ModuleInfo {
  id: string;
  label: string;
  icon: IconType;
  permissions: PermissionInfo[];
}

export const permissionIds = [
  'orders.view', 'orders.pack', 'orders.cancel', 'orders.refund',
  'inventory.view', 'inventory.adjust', 'inventory.hide',
  'refunds.approve', 'tickets.view', 'tickets.note', 'tickets.reply', 'tickets.assign',
  'products.view', 'products.edit', 'products.archive', 'categories.edit', 'offers.view', 'offers.edit',
  'payouts.view', 'payouts.pay',
  'stores.view', 'stores.open', 'stores.edit', 'stores.create',
  'partners.view', 'partners.manage',
  'customers.view', 'customers.contact', 'customers.block',
  'staff.view', 'staff.manage', 'roles.manage',
  'reports.view', 'reports.export', 'activity.view', 'settings.manage',
] as const;

export type Permission = (typeof permissionIds)[number];

export const modules: ModuleInfo[] = [
  {
    id: 'orders', label: 'Orders', icon: ReceiptText, permissions: [
      { id: 'orders.view', label: 'See orders', description: 'Open the order list and order details.' },
      { id: 'orders.pack', label: 'Accept and pack', description: 'Move an order from new to packed and hand it to a rider.', needs: 'orders.view' },
      { id: 'orders.cancel', label: 'Cancel orders', description: 'Stop an order before it is packed. Stock goes back to the shelf.', needs: 'orders.view' },
      { id: 'orders.refund', label: 'Refund and replace', description: 'Return money or send an item again, up to the limit in Settings.', needs: 'orders.view' },
      { id: 'refunds.approve', label: 'Approve above the limit', description: 'Say yes or no to large refunds and replacements.', needs: 'orders.refund' },
    ],
  },
  {
    id: 'support', label: 'Support', icon: Headset, permissions: [
      { id: 'tickets.view', label: 'See tickets', description: 'Problems shoppers told us about.' },
      { id: 'tickets.note', label: 'Write private notes', description: 'Answer questions from the support team. Shoppers never see notes.', needs: 'tickets.view' },
      { id: 'tickets.reply', label: 'Reply and solve', description: 'Write to shoppers, ask the store and solve tickets.', needs: 'tickets.note' },
      { id: 'tickets.assign', label: 'Assign tickets', description: 'Give a ticket to another person.', needs: 'tickets.reply' },
    ],
  },
  {
    id: 'inventory', label: 'Inventory', icon: Warehouse, permissions: [
      { id: 'inventory.view', label: 'See stock', description: 'Stock on the shelf for each product.' },
      { id: 'inventory.adjust', label: 'Change stock', description: 'Receive deliveries and correct counts.', needs: 'inventory.view' },
      { id: 'inventory.hide', label: 'Hide from shoppers', description: 'Stop selling a product at a store without changing its stock.', needs: 'inventory.view' },
    ],
  },
  {
    id: 'catalog', label: 'Products', icon: ShoppingBasket, permissions: [
      { id: 'products.view', label: 'See products', description: 'The master list every store sells from.' },
      { id: 'products.edit', label: 'Add and edit products', description: 'Names, photos, pack sizes and prices.', needs: 'products.view' },
      { id: 'products.archive', label: 'Archive products', description: 'Remove a product from every store.', needs: 'products.edit' },
      { id: 'categories.edit', label: 'Manage categories', description: 'Categories and sub-categories on the website.', needs: 'products.view' },
    ],
  },
  {
    id: 'offers', label: 'Offers', icon: TicketPercent, permissions: [
      { id: 'offers.view', label: 'See offers', description: 'Coupon codes, and how often shoppers used them.' },
      { id: 'offers.edit', label: 'Add and change offers', description: 'Make coupon codes, pause them or end them.', needs: 'offers.view' },
    ],
  },
  {
    id: 'payouts', label: 'Payouts', icon: Wallet, permissions: [
      { id: 'payouts.view', label: 'See payouts', description: 'What each owner earns every week. Owners only see their own.' },
      { id: 'payouts.pay', label: 'Pay owners', description: 'Mark payouts as paid, put them on hold and add adjustments.', needs: 'payouts.view' },
    ],
  },
  {
    id: 'stores', label: 'Stores', icon: Store, permissions: [
      { id: 'stores.view', label: 'See store details', description: 'Address, hours, delivery area and team.' },
      { id: 'stores.open', label: 'Make stores active or inactive', description: 'Stop new orders for a while when a store is too busy.', needs: 'stores.view' },
      { id: 'stores.edit', label: 'Edit stores', description: 'Change hours, address and delivery area.', needs: 'stores.view' },
      { id: 'stores.create', label: 'Add and archive stores', description: 'Bring in a new store, or take one off ZapKart.', needs: 'stores.edit' },
      { id: 'partners.view', label: 'See owners', description: 'The business behind each store, with its papers and bank account.', needs: 'stores.view' },
      { id: 'partners.manage', label: 'Add and edit owners', description: 'Bring in a new business or change its details.', needs: 'partners.view' },
    ],
  },
  {
    id: 'customers', label: 'Shoppers', icon: Users, permissions: [
      { id: 'customers.view', label: 'See shoppers', description: 'Names and order history.' },
      { id: 'customers.contact', label: 'See phone and address', description: 'Without this, contact details stay hidden.', needs: 'customers.view' },
      { id: 'customers.block', label: 'Block shoppers', description: 'Stop a shopper from placing orders.', needs: 'customers.view' },
    ],
  },
  {
    id: 'people', label: 'Staff and roles', icon: UserCog, permissions: [
      { id: 'staff.view', label: 'See staff', description: 'Who works where, and their role.' },
      { id: 'staff.manage', label: 'Invite and edit staff', description: 'Change a person’s role or store, deactivate them, or delete their account.', needs: 'staff.view' },
      { id: 'roles.manage', label: 'Manage roles', description: 'Create roles and choose what they can do.', needs: 'staff.view' },
    ],
  },
  {
    id: 'insights', label: 'Reports and settings', icon: ChartColumn, permissions: [
      { id: 'reports.view', label: 'See reports', description: 'Sales, orders and delivery times.' },
      { id: 'reports.export', label: 'Download reports', description: 'Save report data as a file.', needs: 'reports.view' },
      { id: 'activity.view', label: 'See activity log', description: 'Who changed what, and when.' },
      { id: 'settings.manage', label: 'Change platform settings', description: 'Fees, order rules and alerts for every store.' },
    ],
  },
];

export const permissionInfo = Object.fromEntries(modules.flatMap((m) => m.permissions.map((p) => [p.id, { ...p, module: m }]))) as Record<Permission, PermissionInfo & { module: ModuleInfo }>;

/* ------------------------------------------------------------------- Roles */

/** Where a role works: every store, or only the stores a person is assigned to. */
export type Scope = 'all' | 'store';

/** What the home page leads with. */
export type HomeLayout = 'network' | 'store' | 'packing' | 'stock' | 'catalog' | 'support';

export interface Role {
  id: string;
  name: string;
  description: string;
  scope: Scope;
  home: HomeLayout;
  permissions: Permission[];
  /** Comes with ZapKart. Can be edited, not deleted. */
  builtIn?: boolean;
  /** Cannot be edited at all. */
  locked?: boolean;
}

export const homeLayouts: { value: HomeLayout; label: string; description: string; icon: IconType }[] = [
  { value: 'network', label: 'All stores', description: 'Sales and problems across every store', icon: LayoutGrid },
  { value: 'store', label: 'One store', description: 'Orders, stock and team of a single store', icon: Store },
  { value: 'packing', label: 'Packing', description: 'The next order to pack, then the queue', icon: PackageCheck },
  { value: 'stock', label: 'Stock', description: 'What is running out and needs a refill', icon: Warehouse },
  { value: 'catalog', label: 'Products', description: 'Products that need a photo or a fix', icon: Tags },
  { value: 'support', label: 'Support', description: 'Tickets to answer and refund requests', icon: Headset },
];

export const defaultRoles: Role[] = [
  { id: 'super-admin', name: 'Super admin', description: 'Runs ZapKart. Sees and changes everything in every store.', scope: 'all', home: 'network', permissions: [...permissionIds], builtIn: true, locked: true },
  {
    id: 'store-owner', name: 'Store owner', description: 'Owns one or more stores. Gets a login when the store is added.', scope: 'store', home: 'store', builtIn: true,
    permissions: ['orders.view', 'orders.pack', 'orders.cancel', 'inventory.view', 'inventory.adjust', 'inventory.hide', 'tickets.view', 'tickets.note', 'stores.view', 'stores.open', 'stores.edit', 'partners.view', 'staff.view', 'staff.manage', 'payouts.view', 'reports.view', 'reports.export'],
  },
  {
    id: 'store-manager', name: 'Store manager', description: 'Runs one store: its orders, stock and team.', scope: 'store', home: 'store', builtIn: true,
    permissions: ['orders.view', 'orders.pack', 'orders.cancel', 'inventory.view', 'inventory.adjust', 'inventory.hide', 'tickets.view', 'tickets.note', 'stores.view', 'stores.open', 'staff.view', 'staff.manage', 'reports.view'],
  },
  { id: 'packer', name: 'Order packer', description: 'Accepts and packs orders at one store.', scope: 'store', home: 'packing', builtIn: true, permissions: ['orders.view', 'orders.pack'] },
  { id: 'stock-keeper', name: 'Stock keeper', description: 'Receives deliveries and keeps stock counts right.', scope: 'store', home: 'stock', builtIn: true, permissions: ['inventory.view', 'inventory.adjust', 'inventory.hide'] },
  { id: 'catalog-manager', name: 'Catalog manager', description: 'Looks after products, prices, categories and offers.', scope: 'all', home: 'catalog', builtIn: true, permissions: ['products.view', 'products.edit', 'products.archive', 'categories.edit', 'offers.view', 'offers.edit', 'inventory.view'] },
  { id: 'support', name: 'Support', description: 'Helps shoppers with late, wrong or cancelled orders.', scope: 'all', home: 'support', builtIn: true, permissions: ['orders.view', 'orders.cancel', 'orders.refund', 'tickets.view', 'tickets.note', 'tickets.reply', 'tickets.assign', 'offers.view', 'customers.view', 'customers.contact', 'customers.block'] },
  { id: 'accounts', name: 'Accounts', description: 'Pays store owners. Sees sales, refunds, offers and tickets.', scope: 'all', home: 'network', permissions: ['orders.view', 'tickets.view', 'offers.view', 'payouts.view', 'payouts.pay', 'stores.view', 'partners.view', 'reports.view', 'reports.export'] },
];

/** Turning one permission on or off also moves the ones that depend on it. */
export function togglePermission(current: Permission[], id: Permission, on: boolean): Permission[] {
  const set = new Set(current);
  if (on) {
    for (let p: Permission | undefined = id; p; p = permissionInfo[p].needs) set.add(p);
  } else {
    const drop = (p: Permission) => {
      set.delete(p);
      permissionIds.filter((x) => permissionInfo[x].needs === p && set.has(x)).forEach(drop);
    };
    drop(id);
  }
  return permissionIds.filter((p) => set.has(p));
}

export const activityIcon = History;
export const settingsIcon = Settings;
export const rolesIcon = ShieldCheck;
