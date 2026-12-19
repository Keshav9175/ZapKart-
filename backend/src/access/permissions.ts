/**
 * Who can do what. The same list as the admin dashboard (frontend/admin/src/access/permissions.ts):
 * keep them the same when one changes.
 */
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

export const isPermission = (value: string): value is Permission => (permissionIds as readonly string[]).includes(value);

/** A permission that can't work without another one: "orders.pack" needs "orders.view". */
export const permissionNeeds: Partial<Record<Permission, Permission>> = {
  'orders.pack': 'orders.view',
  'orders.cancel': 'orders.view',
  'orders.refund': 'orders.view',
  'refunds.approve': 'orders.refund',
  'tickets.note': 'tickets.view',
  'tickets.reply': 'tickets.note',
  'tickets.assign': 'tickets.reply',
  'inventory.adjust': 'inventory.view',
  'inventory.hide': 'inventory.view',
  'products.edit': 'products.view',
  'products.archive': 'products.edit',
  'categories.edit': 'products.view',
  'offers.edit': 'offers.view',
  'payouts.pay': 'payouts.view',
  'stores.open': 'stores.view',
  'stores.edit': 'stores.view',
  'stores.create': 'stores.edit',
  'partners.view': 'stores.view',
  'partners.manage': 'partners.view',
  'customers.contact': 'customers.view',
  'customers.block': 'customers.view',
  'staff.manage': 'staff.view',
  'roles.manage': 'staff.view',
  'reports.export': 'reports.view',
};

/** Adds every permission the given ones need, and returns them in the standard order. */
export function withNeeds(list: readonly Permission[]): Permission[] {
  const set = new Set<Permission>();
  for (const start of list) {
    for (let p: Permission | undefined = start; p; p = permissionNeeds[p]) set.add(p);
  }
  return permissionIds.filter((p) => set.has(p));
}

export type Scope = 'all' | 'store';
export type HomeLayout = 'network' | 'store' | 'packing' | 'stock' | 'catalog' | 'support';

export interface BuiltInRole {
  slug: string;
  name: string;
  description: string;
  scope: Scope;
  home: HomeLayout;
  permissions: readonly Permission[];
  locked?: boolean;
}

/** The roles ZapKart comes with. The seed adds them; they can be edited (except Super admin) but not deleted. */
export const builtInRoles: BuiltInRole[] = [
  { slug: 'super-admin', name: 'Super admin', description: 'Runs ZapKart. Sees and changes everything in every store.', scope: 'all', home: 'network', permissions: permissionIds, locked: true },
  {
    slug: 'store-owner', name: 'Store owner', description: 'Owns one or more stores. Gets a login when the store is added.', scope: 'store', home: 'store',
    permissions: ['orders.view', 'orders.pack', 'orders.cancel', 'inventory.view', 'inventory.adjust', 'inventory.hide', 'tickets.view', 'tickets.note', 'stores.view', 'stores.open', 'stores.edit', 'partners.view', 'staff.view', 'staff.manage', 'payouts.view', 'reports.view', 'reports.export'],
  },
  {
    slug: 'store-manager', name: 'Store manager', description: 'Runs one store: its orders, stock and team.', scope: 'store', home: 'store',
    permissions: ['orders.view', 'orders.pack', 'orders.cancel', 'inventory.view', 'inventory.adjust', 'inventory.hide', 'tickets.view', 'tickets.note', 'stores.view', 'stores.open', 'staff.view', 'staff.manage', 'reports.view'],
  },
  { slug: 'packer', name: 'Order packer', description: 'Accepts and packs orders at one store.', scope: 'store', home: 'packing', permissions: ['orders.view', 'orders.pack'] },
  { slug: 'stock-keeper', name: 'Stock keeper', description: 'Receives deliveries and keeps stock counts right.', scope: 'store', home: 'stock', permissions: ['inventory.view', 'inventory.adjust', 'inventory.hide'] },
  { slug: 'catalog-manager', name: 'Catalog manager', description: 'Looks after products, prices, categories and offers.', scope: 'all', home: 'catalog', permissions: ['products.view', 'products.edit', 'products.archive', 'categories.edit', 'offers.view', 'offers.edit', 'inventory.view'] },
  { slug: 'support', name: 'Support', description: 'Helps shoppers with late, wrong or cancelled orders.', scope: 'all', home: 'support', permissions: ['orders.view', 'orders.cancel', 'orders.refund', 'tickets.view', 'tickets.note', 'tickets.reply', 'tickets.assign', 'offers.view', 'customers.view', 'customers.contact', 'customers.block'] },
  { slug: 'accounts', name: 'Accounts', description: 'Pays store owners. Sees sales, refunds, offers and tickets.', scope: 'all', home: 'network', permissions: ['orders.view', 'tickets.view', 'offers.view', 'payouts.view', 'payouts.pay', 'stores.view', 'partners.view', 'reports.view', 'reports.export'] },
];

export const SUPER_ADMIN = 'super-admin';
export const STORE_OWNER = 'store-owner';
