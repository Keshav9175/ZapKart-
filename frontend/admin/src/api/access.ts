/**
 * Staff, roles, platform settings and the activity log, from the API.
 * Each answer is turned into the shape the design's screens already use,
 * so the pages change as little as possible.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/api/client';
import { useAuth } from '@admin/state/Session';
import type { HomeLayout, Permission, Role, Scope } from '@admin/access/permissions';
import { defaultRoles } from '@admin/access/permissions';
import type { Activity, ActivityArea, PlatformSettings, Staff } from '@admin/data/types';
import { ago } from '@admin/data/clock';
import type { ApiStaff } from './auth';

/* ------------------------------------------------------------- Load helper */

/**
 * Loads something once when the page opens, with loading and error states and a reload().
 * reload() after a save shows the server's latest answer.
 */
export function useLoad<T>(load: () => Promise<T>, enabled = true) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>();
  const [loading, setLoading] = useState(true);
  const loader = useRef(load);
  loader.current = load;
  const reload = useCallback(() => {
    setLoading(true);
    setError(undefined);
    return loader.current()
      .then((value) => { setData(value); return value; })
      .catch((e: unknown) => { setError(e); return undefined; })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { if (enabled) void reload(); }, [reload, enabled]);
  return { data, error, loading: loading && enabled, reload };
}

/**
 * Turns a failed request into a sentence for the screen.
 * A 401 means the login ended (logged out elsewhere, or access turned off): back to the login page.
 */
export function useFailure() {
  const { logOut } = useAuth();
  return useCallback((error: unknown): string => {
    if (error instanceof ApiError && error.status === 401) { logOut(); return ''; }
    return error instanceof Error ? error.message : 'Something went wrong. Try again.';
  }, [logOut]);
}

/* ------------------------------------------------------------------- Roles */

interface ApiRole {
  id: number;
  slug: string;
  name: string;
  scope: Scope;
  home: HomeLayout;
  description: string | null;
  builtIn: boolean;
  locked: boolean;
  permissions: Permission[];
  staffCount: number;
}

/** A role as the design uses it (id = the slug, used in addresses), plus the database id the API needs. */
export interface RoleRow extends Role {
  dbId: number;
  staffCount: number;
}

const toRole = (r: ApiRole): RoleRow => ({
  id: r.slug,
  dbId: r.id,
  name: r.name,
  // Built-in roles keep the design's longer description when the database has none
  description: r.description ?? defaultRoles.find((d) => d.id === r.slug)?.description ?? '',
  scope: r.scope,
  home: r.home,
  permissions: r.permissions,
  builtIn: r.builtIn,
  locked: r.locked,
  staffCount: r.staffCount,
});

export const listRoles = async () => (await api<ApiRole[]>('/admin/roles')).map(toRole);

type RoleBody = Pick<Role, 'name' | 'scope' | 'home' | 'permissions'> & { description?: string };

export const createRole = async (role: RoleBody) => toRole(await api<ApiRole>('/admin/roles', { method: 'POST', body: role }));
export const updateRole = async (dbId: number, change: Partial<RoleBody>) => toRole(await api<ApiRole>(`/admin/roles/${dbId}`, { method: 'PATCH', body: change }));
export const deleteRole = (dbId: number) => api<void>(`/admin/roles/${dbId}`, { method: 'DELETE' });

/* ------------------------------------------------------------------- Staff */

/** "Active now", "12 min ago", "Yesterday, 6:05 pm": the design's wording, counted from the real time. */
export function lastSeenText(person: Pick<ApiStaff, 'status' | 'lastSeenAt'>, now = Date.now()): string {
  if (person.status === 'invited') return 'Invited';
  if (!person.lastSeenAt) return 'Never';
  const at = new Date(person.lastSeenAt).getTime();
  return now - at < 2 * 60_000 ? 'Active now' : ago(at, now);
}

/** The real time, updated every 30 seconds (the sample data uses a made-up clock instead). */
export function useRealNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** A staff member as the design uses it, plus the database id the API needs. */
export interface StaffRow extends Staff {
  dbId: number;
  /** Names of their stores, from the database. */
  storeNames: string[];
}

export const toStaffRow = (s: ApiStaff): StaffRow => ({
  id: String(s.id),
  dbId: s.id,
  name: s.name,
  email: s.email,
  phone: s.phone ?? '',
  photo: s.photoUrl ?? undefined,
  roleId: s.role.slug,
  storeIds: s.stores.map((x) => x.slug),
  storeNames: s.stores.map((x) => x.name),
  status: s.status,
  onShift: s.onShift,
  lastSeen: lastSeenText(s),
});

interface StaffList { items: ApiStaff[]; total: number; page: number; pageSize: number }

/** Everyone this person may see (the API leaves out people outside their stores). 100 at a time, all pages. */
export async function listStaff(): Promise<StaffRow[]> {
  const all: ApiStaff[] = [];
  for (let page = 1; ; page += 1) {
    const list = await api<StaffList>(`/admin/staff?page=${page}&pageSize=100`);
    all.push(...list.items);
    if (all.length >= list.total || list.items.length === 0) break;
  }
  return all.map(toStaffRow);
}

/** Sends the invite email. inviteSent is false when the email could not go out: "Send again" later. */
export async function inviteStaff(body: { name: string; email: string; roleId: number; storeIds: number[] }) {
  const answer = await api<{ staff: ApiStaff; inviteSent: boolean }>('/admin/staff', { method: 'POST', body });
  return { staff: toStaffRow(answer.staff), inviteSent: answer.inviteSent };
}

export const updateStaff = async (dbId: number, change: { name?: string; roleId?: number; storeIds?: number[]; status?: 'active' | 'off' }) =>
  toStaffRow(await api<ApiStaff>(`/admin/staff/${dbId}`, { method: 'PATCH', body: change }));

/** For good. Past work keeps their name; the email can be invited again. */
export const deleteStaff = (dbId: number) => api<void>(`/admin/staff/${dbId}`, { method: 'DELETE' });

export const resendInvite = (dbId: number) => api<{ inviteSent: boolean }>(`/admin/staff/${dbId}/invite`, { method: 'POST' });

/** Roles and staff together: the Staff page and the Roles screens both need both. */
export function useTeam(enabled = true) {
  const { data, error, loading, reload } = useLoad(async () => {
    const [roles, staff] = await Promise.all([listRoles(), listStaff()]);
    return { roles, staff };
  }, enabled);
  return {
    ready: !!data,
    roles: data?.roles ?? [],
    staff: data?.staff ?? [],
    /** Only the first load shows the loading state. Reloads after a save keep the old rows on screen. */
    loading: loading && !data,
    failed: !!error && !data,
    reload,
  };
}

/* ---------------------------------------------------------------- Settings */

/** The API keeps money in paise; the design's settings screen works in rupees. */
interface ApiSettings {
  freeDeliveryFrom: number;
  deliveryFee: number;
  handlingFee: number;
  minimumOrder: number;
  maxPerItem: number;
  packWithin: number | null;
  deliverWithin: number | null;
  cashOnDelivery: boolean;
  autoPause: boolean;
  alerts: { late: boolean; stock: boolean; refund: boolean; dailyEmail: boolean };
  replyTargets: { moving: number; delivered: number; other: number };
  refundLimit: number;
  commission: number;
}

const rupeesOf = (paise: number) => paise / 100;
const paiseOf = (rupees: number) => Math.round(rupees * 100);

export const toSettings = (s: ApiSettings): PlatformSettings => ({
  freeDeliveryFrom: rupeesOf(s.freeDeliveryFrom),
  deliveryFee: rupeesOf(s.deliveryFee),
  handlingFee: rupeesOf(s.handlingFee),
  minimumOrder: rupeesOf(s.minimumOrder),
  packWithin: s.packWithin ?? 3,
  deliverWithin: s.deliverWithin ?? 15,
  cashOnDelivery: s.cashOnDelivery,
  autoPause: s.autoPause,
  alertLate: s.alerts.late,
  alertStock: s.alerts.stock,
  alertRefund: s.alerts.refund,
  dailyEmail: s.alerts.dailyEmail,
  replyMoving: s.replyTargets.moving,
  replyDelivered: s.replyTargets.delivered,
  replyOther: Math.round(s.replyTargets.other / 60), // the API counts minutes, this screen shows hours
  refundLimit: rupeesOf(s.refundLimit),
  commission: s.commission,
});

/** Only the fields that changed, in the API's units. Grouped fields (alerts, reply times) are sent whole. */
function toApiChange(next: PlatformSettings, before: PlatformSettings): Partial<ApiSettings> {
  const out: Partial<ApiSettings> = {};
  const moved = (keys: (keyof PlatformSettings)[]) => keys.some((k) => next[k] !== before[k]);
  if (moved(['freeDeliveryFrom'])) out.freeDeliveryFrom = paiseOf(next.freeDeliveryFrom);
  if (moved(['deliveryFee'])) out.deliveryFee = paiseOf(next.deliveryFee);
  if (moved(['handlingFee'])) out.handlingFee = paiseOf(next.handlingFee);
  if (moved(['minimumOrder'])) out.minimumOrder = paiseOf(next.minimumOrder);
  if (moved(['refundLimit'])) out.refundLimit = paiseOf(next.refundLimit);
  if (moved(['commission'])) out.commission = next.commission;
  if (moved(['packWithin'])) out.packWithin = next.packWithin;
  if (moved(['deliverWithin'])) out.deliverWithin = next.deliverWithin;
  if (moved(['cashOnDelivery'])) out.cashOnDelivery = next.cashOnDelivery;
  if (moved(['autoPause'])) out.autoPause = next.autoPause;
  if (moved(['alertLate', 'alertStock', 'alertRefund', 'dailyEmail'])) out.alerts = { late: next.alertLate, stock: next.alertStock, refund: next.alertRefund, dailyEmail: next.dailyEmail };
  if (moved(['replyMoving', 'replyDelivered', 'replyOther'])) out.replyTargets = { moving: next.replyMoving, delivered: next.replyDelivered, other: next.replyOther * 60 };
  return out;
}

export const getSettings = async () => toSettings(await api<ApiSettings>('/admin/settings'));

export const saveSettings = async (next: PlatformSettings, before: PlatformSettings) =>
  toSettings(await api<ApiSettings>('/admin/settings', { method: 'PATCH', body: toApiChange(next, before) }));

/** Fees and order rules every staff member may read (no commission or alert switches). */
export async function getPublicSettings(): Promise<Partial<PlatformSettings>> {
  const s = await api<Pick<ApiSettings, 'freeDeliveryFrom' | 'deliveryFee' | 'handlingFee' | 'minimumOrder' | 'deliverWithin' | 'cashOnDelivery'>>('/settings');
  return {
    freeDeliveryFrom: rupeesOf(s.freeDeliveryFrom), deliveryFee: rupeesOf(s.deliveryFee), handlingFee: rupeesOf(s.handlingFee),
    minimumOrder: rupeesOf(s.minimumOrder), deliverWithin: s.deliverWithin ?? 15, cashOnDelivery: s.cashOnDelivery,
  };
}

/** Reply targets and refund limit, for every staff member (the Refund dialog and the support queue use them). */
export async function getSupportSettings(): Promise<Partial<PlatformSettings>> {
  const s = await api<Pick<ApiSettings, 'replyTargets' | 'refundLimit'>>('/admin/settings/support');
  return {
    replyMoving: s.replyTargets.moving, replyDelivered: s.replyTargets.delivered,
    replyOther: Math.round(s.replyTargets.other / 60), // minutes → hours, as toSettings does
    refundLimit: rupeesOf(s.refundLimit),
  };
}

/* ---------------------------------------------------------------- Activity */

interface ApiActivity {
  id: string;
  byId: number | null;
  byName: string;
  text: string;
  area: ActivityArea;
  storeId: number | null;
  target: { type: string; id: number } | null;
  at: string;
}

/** One page of the log, newest first. Pass the last page's nextBefore for older entries. */
export async function listActivity(before?: string): Promise<{ items: Activity[]; nextBefore: string | null }> {
  const query = new URLSearchParams({ limit: '100', ...(before && { before }) });
  const page = await api<{ items: ApiActivity[]; nextBefore: string | null }>(`/admin/activity?${query}`);
  return {
    items: page.items.map((a) => ({ id: a.id, who: a.byName, text: a.text, area: a.area, storeId: a.storeId ? String(a.storeId) : undefined, at: new Date(a.at).getTime() })),
    nextBefore: page.nextBefore,
  };
}
