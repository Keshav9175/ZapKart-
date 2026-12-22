import { readFileSync } from 'node:fs';
import type { Knex } from 'knex';
import { seal } from '../../common/secret-box.ts'; // .ts: knex runs this file directly with Node
import { checkSampleData } from '../sample-data.ts'; // .ts: knex runs this file directly with Node

// The design's sample businesses and stores (stores.json), and stock for every pack in every store.
// Runs after catalog.ts (seeds run in name order), so every product and pack exists.
// Safe to run again: a business or store that exists is left alone, and stock rows that exist keep their counts.

interface SeedPartner {
  slug: string;
  name: string;
  kind: string;
  ownerName: string;
  email: string;
  phone: string;
  gst: string;
  pan: string;
  fssaiNumber: string;
  fssaiValidTill: string;
  bankHolder: string;
  bankAccount: string;
  bankIfsc: string | null;
  commission: number | null;
}

interface SeedStore {
  slug: string;
  partner: string; // the business slug
  name: string;
  building: string;
  street: string;
  area: string;
  landmark: string | null;
  pincode: string;
  city: string;
  state: string;
  phone: string;
  opensAt: string; // "06:00"
  closesAt: string;
  radiusKm: number;
  etaMinutes: number;
  status: 'setup' | 'open' | 'paused' | 'closed';
  pauseReason: string | null;
  premises: 'owned' | 'rented';
  pincodes: string[];
}

const data: { partners: SeedPartner[]; stores: SeedStore[] } = JSON.parse(readFileSync(new URL('./stores.json', import.meta.url), 'utf8'));

// The same shortages the website's sample data shows ("product/pack label" → units).
const shortages: Record<string, Record<string, number>> = {
  indiranagar: { 'cheese/10 slices': 0, 'coriander/100 g': 3, 'apple/4 pieces': 4, 'milk/500 ml': 9 },
  hsr: { 'eggs/*': 0 },
  koramangala: { 'paneer/*': 0, 'coriander/*': 0, 'bread/*': 0, 'apple/*': 0, 'gulab-jamun/*': 0 },
};

/** Numbers that look random but are the same on every run (so two developers see the same stock). */
function numbers(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function seed(knex: Knex): Promise<void> {
  checkSampleData('stores');
  const key = process.env.DATA_KEY;
  if (!key) throw new Error('DATA_KEY is missing in .env. The sample bank accounts are locked with it.');

  await knex.transaction(async (trx) => {
    // 1. Businesses
    const partnerIds = new Map<string, number>();
    for (const p of data.partners) {
      const found = await trx('partners').where({ slug: p.slug }).first<{ id: number } | undefined>('id');
      if (found) { partnerIds.set(p.slug, Number(found.id)); continue; }
      const [id] = await trx('partners').insert({
        slug: p.slug, name: p.name, kind: p.kind, owner_name: p.ownerName, email: p.email, phone: p.phone,
        gst: p.gst, pan: p.pan, fssai_number: p.fssaiNumber, fssai_valid_till: p.fssaiValidTill,
        bank_holder: p.bankHolder, bank_account_enc: seal(p.bankAccount, key), bank_account_last4: p.bankAccount.slice(-4), bank_ifsc: p.bankIfsc,
        commission: p.commission, status: 'invited',
      });
      partnerIds.set(p.slug, Number(id));
    }

    // 2. Stores and the PIN codes they deliver to
    const storeIds = new Map<string, number>();
    for (const s of data.stores) {
      const found = await trx('stores').where({ slug: s.slug }).first<{ id: number } | undefined>('id');
      if (found) { storeIds.set(s.slug, Number(found.id)); continue; }
      const [id] = await trx('stores').insert({
        partner_id: partnerIds.get(s.partner), slug: s.slug, name: s.name, building: s.building, street: s.street, area: s.area, landmark: s.landmark,
        pincode: s.pincode, city: s.city, state: s.state, phone: s.phone, opens_at: s.opensAt, closes_at: s.closesAt,
        radius_km: s.radiusKm, eta_minutes: s.etaMinutes, status: s.status, pause_reason: s.pauseReason, premises: s.premises,
      });
      await trx('store_pincodes').insert(s.pincodes.map((pincode) => ({ store_id: id, pincode })));
      storeIds.set(s.slug, Number(id));
    }

    // 3. Stock: every pack in every store. A store still being set up starts empty.
    const packs = await trx('product_packs as k').join('products as p', 'p.id', 'k.product_id')
      .select<{ id: number; productId: number; slug: string; label: string }[]>('k.id', 'k.product_id as productId', 'p.slug', 'k.label')
      .orderBy('k.id');
    let rows = 0;
    for (const [index, s] of data.stores.entries()) {
      const next = numbers(900 + index * 17);
      const short = shortages[s.slug] ?? {};
      const stock = packs.map((k) => {
        const full = Math.max(12, Math.round(20 * (0.7 + next() * 0.8)));
        const roll = next();
        const reorderAt = Math.max(4, Math.round(full * 0.25));
        let units = s.status === 'setup' ? 0 : roll < 0.035 ? 0 : roll < 0.11 ? Math.max(1, Math.round(reorderAt * next())) : full;
        const set = short[`${k.slug}/${k.label}`] ?? short[`${k.slug}/*`];
        if (set !== undefined) units = set;
        return { store_id: storeIds.get(s.slug), pack_id: k.id, product_id: k.productId, stock: units, reorder_at: reorderAt, hidden: s.status !== 'setup' && next() < 0.015 };
      });
      // Rows that exist keep their counts: staff may have changed them
      await trx('inventory').insert(stock).onConflict(['store_id', 'pack_id']).ignore();
      rows += stock.length;
    }
    console.log(`Sample stores ready: ${data.partners.length} businesses, ${data.stores.length} stores, ${rows} stock rows.`);
  });
}
