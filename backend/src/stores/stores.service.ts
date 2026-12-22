import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Knex } from 'knex';
import { canSeeStore, storeLimit, type StaffPrincipal } from '../access/access.service.js';
import { STORE_OWNER, type Permission } from '../access/permissions.js';
import { ActivityService } from '../activity/activity.service.js';
import { seal } from '../common/secret-box.js';
import type { Env } from '../config/env.js';
import { MYSQL } from '../database/mysql.provider.js';
import { INVITE_DAYS, newLinkToken, StaffService } from '../staff/staff.service.js';
import type { PartnerInput, PartnerUpdate, PartnerView, StoreInput, StoreStatusBody, StoreUpdate, StoreView } from './stores.schemas.js';

type Db = Knex | Knex.Transaction;

interface PartnerRow {
  id: number; slug: string; name: string; kind: string | null; owner_name: string; email: string; phone: string;
  gst: string | null; pan: string | null; fssai_number: string | null; fssai_valid_till: Date | string | null;
  bank_holder: string | null; bank_account_last4: string | null; bank_ifsc: string | null; commission: string | null; created_at: Date;
  login: PartnerView['login'] | null; store_count: number;
}

interface StoreRow {
  id: number; slug: string; partner_id: number; partner_slug: string; name: string; building: string | null; street: string | null; area: string | null; landmark: string | null;
  pincode: string | null; city: string | null; state: string | null; phone: string | null; opens_at: string; closes_at: string;
  radius_km: string | null; eta_minutes: number; status: StoreView['status']; pause_reason: string | null;
  status_before_archive: StoreView['statusBeforeArchive']; premises: StoreView['premises']; created_at: Date;
}

/** "Lakeview Supermart" → "lakeview-supermart". */
const slugify = (name: string) => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item';
/** Today in India, "2026-12-21": a licence that ended yesterday is no good. */
const todayInIndia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const dayText = (d: Date | string | null) => (d === null ? null : typeof d === 'string' ? d.slice(0, 10) : new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC' }).format(d));

const noPartner = () => new NotFoundException({ code: 'NO_PARTNER', message: 'This business does not exist, or is not one of yours.' });
const noStore = () => new NotFoundException({ code: 'NO_STORE', message: 'This store does not exist, or is not one of yours.' });
const need = (viewer: StaffPrincipal, permission: Permission) => {
  if (!viewer.permissions.has(permission)) throw new ForbiddenException({ code: 'NOT_ALLOWED', message: 'Your role can’t do this. Ask a super admin.' });
};

/** Businesses that own stores, their stores, and the store owner's admin login. */
@Injectable()
export class StoresService {
  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    private readonly activity: ActivityService,
    private readonly staff: StaffService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /* ================================================================ businesses */

  private partnerQuery(db: Db = this.db) {
    return db('partners as p').select(
      'p.id', 'p.slug', 'p.name', 'p.kind', 'p.owner_name', 'p.email', 'p.phone', 'p.gst', 'p.pan', 'p.fssai_number', 'p.fssai_valid_till',
      'p.bank_holder', 'p.bank_account_last4', 'p.bank_ifsc', 'p.commission', 'p.created_at',
      // The owner's login, found by the business it belongs to
      db('staff as o').join('roles as r', 'r.id', 'o.role_id').where('r.slug', STORE_OWNER).whereRaw('o.partner_id = p.id').select('o.status').limit(1).as('login'),
      db('stores as s').whereRaw('s.partner_id = p.id').whereNot('s.status', 'closed').count('*').as('store_count'),
    );
  }

  private toPartner(r: PartnerRow): PartnerView {
    return {
      id: Number(r.id), slug: r.slug, name: r.name, kind: r.kind ?? 'Sole owner', ownerName: r.owner_name, email: r.email, phone: r.phone,
      gst: r.gst, pan: r.pan, fssaiNumber: r.fssai_number, fssaiValidTill: dayText(r.fssai_valid_till),
      bank: { holder: r.bank_holder, last4: r.bank_account_last4, ifsc: r.bank_ifsc },
      commission: r.commission === null ? null : Number(r.commission),
      login: r.login ?? 'none', storeCount: Number(r.store_count), createdAt: r.created_at.toISOString(),
    };
  }

  /** Staff who only see some stores see the businesses behind those stores. */
  private limitPartners(query: Knex.QueryBuilder, viewer: StaffPrincipal) {
    const limit = storeLimit(viewer);
    if (limit) query.where((q) => q.whereIn('p.id', this.db('stores').whereIn('id', limit.length ? limit : [0]).select('partner_id')).orWhere('p.id', viewer.partnerId ?? 0));
    return query;
  }

  async listPartners(viewer: StaffPrincipal): Promise<PartnerView[]> {
    const rows = await this.limitPartners(this.partnerQuery(), viewer).orderBy('p.name');
    return (rows as PartnerRow[]).map((r) => this.toPartner(r));
  }

  async getPartner(id: number, viewer: StaffPrincipal, db: Db = this.db): Promise<PartnerView> {
    const row = await this.limitPartners(this.partnerQuery(db), viewer).where('p.id', id).first();
    if (!row) throw noPartner();
    return this.toPartner(row as PartnerRow);
  }

  private checkLicence(till: string | undefined) {
    if (till && till < todayInIndia()) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'fssaiValidTill', message: 'This licence has ended. Ask for a new one.' });
  }

  private async checkPartnerUnique(db: Db, body: { name?: string; email?: string }, except?: { id: number; ownerStaffId?: number }) {
    if (body.name) {
      const same = await db('partners').whereRaw('LOWER(name) = ?', [body.name.toLowerCase()]).whereNot('id', except?.id ?? 0).first('id');
      if (same) throw new ConflictException({ code: 'NAME_TAKEN', field: 'name', message: 'This business is already added.' });
    }
    if (body.email) {
      const owner = await db('partners').where({ email: body.email }).whereNot('id', except?.id ?? 0).first('id');
      if (owner) throw new ConflictException({ code: 'EMAIL_TAKEN', field: 'email', message: 'Another owner uses this email.' });
      const person = await db('staff').where({ email: body.email }).whereNot('id', except?.ownerStaffId ?? 0).first('id');
      if (person) throw new ConflictException({ code: 'EMAIL_TAKEN', field: 'email', message: 'Someone on the team already uses this email.' });
    }
  }

  private async uniqueSlug(db: Db, table: 'partners' | 'stores', name: string) {
    const base = slugify(name);
    const taken = new Set(await db(table).where('slug', 'like', `${base}%`).pluck<string[]>('slug'));
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
    return slug;
  }

  /** Adds a business. Its owner gets an admin login by email, to set their own password. */
  async createPartner(body: PartnerInput, viewer: StaffPrincipal): Promise<{ partner: PartnerView; inviteSent: boolean }> {
    this.checkLicence(body.fssaiValidTill);
    const key = this.config.get('DATA_KEY', { infer: true });
    const { token, hash } = newLinkToken();

    const id = await this.db.transaction(async (trx) => {
      await this.checkPartnerUnique(trx, body);
      const ownerRole = await trx('roles').where({ slug: STORE_OWNER }).first<{ id: number } | undefined>('id');
      if (!ownerRole) throw new ConflictException({ code: 'NO_ROLE', message: 'The Store owner role is missing. Run npm run db:seed.' });
      const [partnerId] = await trx('partners').insert({
        slug: await this.uniqueSlug(trx, 'partners', body.name), name: body.name, kind: body.kind, owner_name: body.ownerName, email: body.email, phone: body.phone,
        gst: body.gst, pan: body.pan, fssai_number: body.fssaiNumber, fssai_valid_till: body.fssaiValidTill,
        bank_holder: body.bankHolder, bank_account_enc: seal(body.bankAccount, key), bank_account_last4: body.bankAccount.slice(-4), bank_ifsc: body.bankIfsc,
        commission: body.commission, status: 'invited',
      });
      await trx('staff').insert({
        name: body.ownerName, email: body.email, phone: body.phone, role_id: ownerRole.id, partner_id: partnerId, status: 'invited',
        invite_token_hash: hash, invite_expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      });
      return Number(partnerId);
    });

    const inviteSent = await this.staff.sendInvite(body.email, body.ownerName, viewer.name, token);
    await this.activity.log({ by: viewer, area: 'stores', text: `Added the business ${body.name}, owned by ${body.ownerName}`, target: { type: 'partner', id } });
    return { partner: await this.getPartner(id, viewer), inviteSent };
  }

  async updatePartner(id: number, body: PartnerUpdate, viewer: StaffPrincipal): Promise<PartnerView> {
    const before = await this.getPartner(id, viewer);
    this.checkLicence(body.fssaiValidTill);
    if ((body.gst && !body.pan && before.pan && body.gst.slice(2, 12) !== before.pan) || (body.pan && !body.gst && before.gst && before.gst.slice(2, 12) !== body.pan)) {
      throw new BadRequestException({ code: 'INVALID_INPUT', field: 'pan', message: 'This PAN doesn’t match the GST number.' });
    }

    await this.db.transaction(async (trx) => {
      const owner = await trx('staff as o').join('roles as r', 'r.id', 'o.role_id').where({ 'o.partner_id': id, 'r.slug': STORE_OWNER }).first<{ id: number } | undefined>('o.id');
      await this.checkPartnerUnique(trx, { name: body.name && body.name !== before.name ? body.name : undefined, email: body.email && body.email !== before.email ? body.email : undefined }, { id, ownerStaffId: owner?.id });
      const row: Record<string, unknown> = {};
      const columns: [keyof PartnerUpdate, string][] = [['name', 'name'], ['kind', 'kind'], ['ownerName', 'owner_name'], ['email', 'email'], ['phone', 'phone'], ['gst', 'gst'], ['pan', 'pan'],
        ['fssaiNumber', 'fssai_number'], ['fssaiValidTill', 'fssai_valid_till'], ['bankHolder', 'bank_holder'], ['bankIfsc', 'bank_ifsc'], ['commission', 'commission']];
      for (const [field, column] of columns) if (body[field] !== undefined) row[column] = body[field];
      if (body.bankAccount) {
        row.bank_account_enc = seal(body.bankAccount, this.config.get('DATA_KEY', { infer: true }));
        row.bank_account_last4 = body.bankAccount.slice(-4);
      }
      await trx('partners').where({ id }).update(row);
      // The owner's login keeps the same name, email and phone
      const person: Record<string, unknown> = {};
      if (body.ownerName) person.name = body.ownerName;
      if (body.email) person.email = body.email;
      if (body.phone) person.phone = body.phone;
      if (owner && Object.keys(person).length) await trx('staff').where({ id: owner.id }).update(person);
    });

    const name = body.name ?? before.name;
    await this.activity.log({ by: viewer, area: 'stores', text: `Updated owner details of ${name}`, target: { type: 'partner', id } });
    if (body.bankAccount && body.bankAccount.slice(-4) !== before.bank.last4) {
      await this.activity.log({ by: viewer, area: 'stores', text: `Changed the bank account of ${name} to one ending ${body.bankAccount.slice(-4)}`, target: { type: 'partner', id } });
    }
    return this.getPartner(id, viewer);
  }

  /** A new login email for an owner who hasn't set a password yet. Makes the login if it is missing (sample data). */
  async sendOwnerLogin(id: number, viewer: StaffPrincipal): Promise<{ inviteSent: boolean }> {
    const partner = await this.getPartner(id, viewer);
    if (partner.login === 'active') throw new ConflictException({ code: 'ALREADY_JOINED', message: 'The owner has already set a password.' });
    if (partner.login === 'off') throw new ConflictException({ code: 'ACCESS_OFF', message: 'The owner’s access is turned off. Turn it on under Staff first.' });
    const { token, hash } = newLinkToken();
    const link = { invite_token_hash: hash, invite_expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000) };

    await this.db.transaction(async (trx) => {
      if (partner.login === 'invited') {
        await trx('staff').where({ partner_id: id, status: 'invited' }).update(link);
        return;
      }
      if (await trx('staff').where({ email: partner.email }).first('id')) {
        throw new ConflictException({ code: 'EMAIL_TAKEN', field: 'email', message: 'Someone on the team already uses the owner’s email. Change it first.' });
      }
      const role = await trx('roles').where({ slug: STORE_OWNER }).first<{ id: number }>('id');
      const [staffId] = await trx('staff').insert({ name: partner.ownerName, email: partner.email, phone: partner.phone, role_id: role.id, partner_id: id, status: 'invited', ...link });
      const storeIds = await trx('stores').where({ partner_id: id }).whereNot('status', 'closed').pluck<number[]>('id');
      if (storeIds.length) await trx('staff_stores').insert(storeIds.map((store_id) => ({ staff_id: staffId, store_id })));
    });

    const inviteSent = await this.staff.sendInvite(partner.email, partner.ownerName, viewer.name, token);
    await this.activity.log({ by: viewer, area: 'stores', text: `Sent ${partner.ownerName} of ${partner.name} a new login email`, target: { type: 'partner', id } });
    return { inviteSent };
  }

  /* ================================================================ stores */

  private toStore(r: StoreRow, pincodes: string[]): StoreView {
    return {
      id: Number(r.id), slug: r.slug, partnerId: Number(r.partner_id), partnerSlug: r.partner_slug, name: r.name,
      address: { building: r.building ?? '', street: r.street ?? '', area: r.area ?? '', landmark: r.landmark ?? '', pin: r.pincode ?? '', city: r.city ?? '', state: r.state ?? '' },
      pincodes, phone: r.phone ?? '', opensAt: r.opens_at.slice(0, 5), closesAt: r.closes_at.slice(0, 5),
      radiusKm: Number(r.radius_km ?? 0), etaMinutes: r.eta_minutes, status: r.status, pauseReason: r.pause_reason,
      statusBeforeArchive: r.status_before_archive, premises: r.premises, createdAt: r.created_at.toISOString(),
    };
  }

  /** A store row with the short name of the business that owns it. */
  private storeQuery(db: Db = this.db) {
    return db('stores as s').join('partners as p', 'p.id', 's.partner_id').select('s.*', 'p.slug as partner_slug');
  }

  private async withPincodes(rows: StoreRow[], db: Db = this.db): Promise<StoreView[]> {
    const pins = rows.length ? await db('store_pincodes').whereIn('store_id', rows.map((r) => r.id)).orderBy('pincode').select<{ store_id: number; pincode: string }[]>('store_id', 'pincode') : [];
    return rows.map((r) => this.toStore(r, pins.filter((p) => Number(p.store_id) === Number(r.id)).map((p) => p.pincode)));
  }

  /** Every store the person may see. Any logged-in staff member: the store picker and order pages need the names. */
  async listStores(viewer: StaffPrincipal): Promise<StoreView[]> {
    const query = this.storeQuery().orderBy('s.name');
    const limit = storeLimit(viewer);
    if (limit) query.whereIn('s.id', limit.length ? limit : [0]);
    return this.withPincodes((await query) as StoreRow[]);
  }

  async getStore(id: number, viewer: StaffPrincipal, db: Db = this.db): Promise<StoreView> {
    if (!canSeeStore(viewer, id)) throw noStore();
    const row = await this.storeQuery(db).where('s.id', id).first<StoreRow | undefined>();
    if (!row) throw noStore();
    return (await this.withPincodes([row], db))[0];
  }

  /** Two stores that are not archived can't deliver to the same PIN code: the website would not know which one to use. */
  private async checkPincodes(db: Db, pincodes: string[], exceptStoreId = 0) {
    const taken = await db('store_pincodes as sp').join('stores as s', 's.id', 'sp.store_id')
      .whereIn('sp.pincode', pincodes).whereNot('s.id', exceptStoreId).whereNot('s.status', 'closed')
      .first<{ name: string; pincode: string } | undefined>('s.name', 'sp.pincode');
    if (taken) throw new ConflictException({ code: 'PINCODE_TAKEN', field: 'pincodes', message: `${taken.name} already delivers to ${taken.pincode}.` });
  }

  private async checkStoreName(db: Db, name: string, exceptStoreId = 0) {
    const same = await db('stores').whereRaw('LOWER(name) = ?', [name.toLowerCase()]).whereNot('id', exceptStoreId).first('id');
    if (same) throw new ConflictException({ code: 'NAME_TAKEN', field: 'name', message: 'A store with this name already exists.' });
  }

  private storeColumns(body: StoreUpdate) {
    const row: Record<string, unknown> = {};
    if (body.name !== undefined) row.name = body.name;
    if (body.phone !== undefined) row.phone = body.phone;
    if (body.address) {
      const a = body.address;
      Object.assign(row, { building: a.building, street: a.street, area: a.area, landmark: a.landmark || null, pincode: a.pin, city: a.city, state: a.state });
    }
    if (body.opensAt !== undefined) row.opens_at = body.opensAt;
    if (body.closesAt !== undefined) row.closes_at = body.closesAt;
    if (body.radiusKm !== undefined) row.radius_km = body.radiusKm;
    if (body.etaMinutes !== undefined) row.eta_minutes = body.etaMinutes;
    if (body.premises !== undefined) row.premises = body.premises;
    return row;
  }

  /** A new store starts "setting up", with an empty shelf for every pack, and shows up in its owner's login. */
  async createStore(body: StoreInput, viewer: StaffPrincipal): Promise<StoreView> {
    await this.getPartner(body.partnerId, viewer); // must exist and be visible
    const id = await this.db.transaction(async (trx) => {
      await this.checkStoreName(trx, body.name);
      await this.checkPincodes(trx, body.pincodes);
      const [id] = await trx('stores').insert({ partner_id: body.partnerId, slug: await this.uniqueSlug(trx, 'stores', body.name), status: 'setup', ...this.storeColumns(body) });
      await trx('store_pincodes').insert(body.pincodes.map((pincode) => ({ store_id: id, pincode })));
      // One shelf row per pack: stock 0 until the first delivery
      await trx.raw(
        `INSERT INTO inventory (store_id, pack_id, product_id, stock, reorder_at)
         SELECT ?, k.id, k.product_id, 0, 5 FROM product_packs k JOIN products p ON p.id = k.product_id WHERE p.status <> 'archived'`,
        [id],
      );
      // The owner sees it with their login
      const owners = await trx('staff as o').join('roles as r', 'r.id', 'o.role_id').where({ 'o.partner_id': body.partnerId, 'r.slug': STORE_OWNER }).pluck<number[]>('o.id');
      if (owners.length) await trx('staff_stores').insert(owners.map((staff_id) => ({ staff_id, store_id: id })));
      return Number(id);
    });
    await this.activity.log({ by: viewer, area: 'stores', text: `Created the store ${body.name}`, storeId: id, target: { type: 'store', id } });
    return this.getStore(id, viewer);
  }

  async updateStore(id: number, body: StoreUpdate, viewer: StaffPrincipal): Promise<StoreView> {
    const before = await this.getStore(id, viewer);
    if (body.opensAt && !body.closesAt && before.closesAt <= body.opensAt) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'closesAt', message: 'Closing time must be after opening time.' });
    if (body.closesAt && !body.opensAt && body.closesAt <= before.opensAt) throw new BadRequestException({ code: 'INVALID_INPUT', field: 'closesAt', message: 'Closing time must be after opening time.' });
    await this.db.transaction(async (trx) => {
      if (body.name && body.name.toLowerCase() !== before.name.toLowerCase()) await this.checkStoreName(trx, body.name, id);
      const row = this.storeColumns(body);
      if (Object.keys(row).length) await trx('stores').where({ id }).update(row);
      if (body.pincodes) {
        if (before.status !== 'closed') await this.checkPincodes(trx, body.pincodes, id);
        await trx('store_pincodes').where({ store_id: id }).delete();
        await trx('store_pincodes').insert(body.pincodes.map((pincode) => ({ store_id: id, pincode })));
      }
    });
    await this.activity.log({ by: viewer, area: 'stores', text: `Updated details of ${body.name ?? before.name}`, storeId: id, target: { type: 'store', id } });
    return this.getStore(id, viewer);
  }

  /** Active, inactive, archived, or back from the archive. Each needs its own permission. */
  async setStatus(id: number, body: StoreStatusBody, viewer: StaffPrincipal): Promise<StoreView> {
    const store = await this.getStore(id, viewer);
    const wrong = (message: string) => new ConflictException({ code: 'WRONG_STATUS', message });
    let change: Record<string, unknown>;
    let text: string;

    switch (body.action) {
      case 'open':
        need(viewer, 'stores.open');
        if (store.status === 'setup') need(viewer, 'stores.edit'); // the first opening is part of setting up
        if (store.status !== 'paused' && store.status !== 'setup') throw wrong(store.status === 'open' ? 'This store is already active.' : 'Bring the store back from the archive first.');
        // Opened by hand while it is still busy: the automatic pause leaves it alone until it caught up
        change = { status: 'open', pause_reason: null, auto_pause: this.db.raw("IF(auto_pause = 'paused', 'kept_open', NULL)") };
        text = `Made ${store.name} active`;
        break;
      case 'pause':
        need(viewer, 'stores.open');
        if (store.status !== 'open') throw wrong('Only an active store can be made inactive.');
        change = { status: 'paused', pause_reason: body.reason, auto_pause: null };
        text = `Made ${store.name} inactive: ${body.reason!.toLowerCase()}`;
        break;
      case 'archive':
        need(viewer, 'stores.create');
        if (store.status === 'closed') throw wrong('This store is already archived.');
        change = { status: 'closed', status_before_archive: store.status, auto_pause: null };
        text = `Archived the store ${store.name}`;
        break;
      case 'restore': {
        need(viewer, 'stores.create');
        if (store.status !== 'closed') throw wrong('This store is not archived.');
        await this.checkPincodes(this.db, store.pincodes, id); // someone else may deliver there by now
        const setup = store.statusBeforeArchive === 'setup';
        change = { status: setup ? 'setup' : 'paused', pause_reason: setup ? null : 'Back from the archive', status_before_archive: null };
        text = `Brought back the store ${store.name}`;
        break;
      }
    }

    await this.db('stores').where({ id }).update(change);
    await this.activity.log({ by: viewer, area: 'stores', text, storeId: id, target: { type: 'store', id } });
    return this.getStore(id, viewer);
  }
}
