import { Inject, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Knex } from 'knex';
import type { Model } from 'mongoose';
import { MYSQL } from '../database/mysql.provider.js';
import { SettingsService } from '../settings/settings.service.js';
import { Cart, type SavedLine } from './cart.schema.js';
import type { CartInput, CartView } from './cart.schemas.js';

const KEEP_MS = 30 * 86_400_000; // 30 days after the last change
const isDuplicate = (error: unknown) => (error as { code?: number } | null)?.code === 11000;

/** The saved cart of a logged-in shopper. Guests keep theirs in the browser until they log in. */
@Injectable()
export class CartService {
  private readonly logger = new Logger('Cart');

  constructor(
    @Inject(MYSQL) private readonly db: Knex,
    @InjectModel(Cart.name) private readonly carts: Model<Cart>,
    private readonly settings: SettingsService,
  ) {}

  async get(customerId: number): Promise<CartView> {
    const cart = await this.carts.findOne({ customerId }).lean();
    // Checked on reading too: something may have left the shop since
    return this.view(await this.clean(cart?.lines ?? []), cart?.couponCode ?? null);
  }

  /** The whole cart, as the shopper's screen shows it now. */
  async replace(customerId: number, input: CartInput): Promise<CartView> {
    const lines = await this.clean(input.lines);
    const write = () => this.carts.updateOne({ customerId }, { $set: { lines, couponCode: input.couponCode, expiresAt: new Date(Date.now() + KEEP_MS) } }, { upsert: true });
    // Two tabs at once can both try to create it. The second one then finds it and changes it
    await write().catch((error: unknown) => { if (isDuplicate(error)) return write(); throw error; });
    return this.view(lines, input.couponCode);
  }

  /**
   * Right after logging in: what the guest put in the cart joins the saved cart.
   * The same size in both keeps the bigger number, so sending it twice changes nothing.
   */
  async merge(customerId: number, input: CartInput): Promise<CartView> {
    const saved = await this.carts.findOne({ customerId }).lean();
    const all = new Map<number, number>();
    for (const l of [...(saved?.lines ?? []), ...input.lines]) all.set(l.packId, Math.max(all.get(l.packId) ?? 0, l.quantity));
    return this.replace(customerId, {
      lines: [...all].slice(0, 100).map(([packId, quantity]) => ({ packId, quantity })),
      couponCode: input.couponCode ?? saved?.couponCode ?? null,
    });
  }

  /**
   * An order went through: takes what was ordered out of the cart. Anything added since stays.
   * Never throws: the order is already placed, and a cart that is a bit wrong must not turn that into an error.
   */
  async takeOut(customerId: number, ordered: { packId: number; quantity: number }[]): Promise<void> {
    try {
      const cart = await this.carts.findOne({ customerId }).lean();
      if (!cart) return;
      const lines = cart.lines
        .map((l) => ({ ...l, quantity: l.quantity - (ordered.find((o) => o.packId === l.packId)?.quantity ?? 0) }))
        .filter((l) => l.quantity > 0);
      await this.carts.updateOne({ customerId }, { $set: { lines, couponCode: null } });
    } catch (error) {
      this.logger.warn(`Cart of shopper ${customerId} was not emptied after an order: ${(error as Error).message}`);
    }
  }

  async forget(customerId: number): Promise<void> {
    await this.carts.deleteOne({ customerId });
  }

  /** Only sizes still sold, each once, and never more than the "most per item" setting. */
  private async clean(lines: { packId: number; quantity: number }[]): Promise<SavedLine[]> {
    if (!lines.length) return [];
    const wanted = new Map<number, number>();
    for (const l of lines) wanted.set(l.packId, (wanted.get(l.packId) ?? 0) + l.quantity);
    const [{ maxPerItem }, packs] = await Promise.all([
      this.settings.get(),
      this.db('product_packs as k').join('products as p', 'p.id', 'k.product_id').whereIn('k.id', [...wanted.keys()]).where({ 'k.active': true, 'p.status': 'live' })
        .select<{ id: number; product_id: number }[]>('k.id', 'k.product_id'),
    ]);
    const productOf = new Map(packs.map((k) => [Number(k.id), Number(k.product_id)]));
    return [...wanted].flatMap(([packId, quantity]) => {
      const productId = productOf.get(packId);
      return productId ? [{ productId, packId, quantity: Math.min(quantity, maxPerItem) }] : [];
    });
  }

  private view(lines: SavedLine[], couponCode: string | null): CartView {
    return { lines: lines.map(({ packId, quantity }) => ({ packId, quantity })), couponCode };
  }
}
