import { createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

const API = 'https://api.razorpay.com/v1';

/** A payment as Razorpay reports it. */
export interface RazorpayPayment {
  id: string;
  order_id: string;
  amount: number;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  method: string;
}

/**
 * Talks to Razorpay (TEST mode only, see env.ts) with its REST API: no extra library needed.
 * The secret stays on the server. The browser only ever gets the key id, which is public.
 */
@Injectable()
export class RazorpayService {
  private readonly logger = new Logger('Razorpay');
  private readonly keyId?: string;
  private readonly secret?: string;

  constructor(config: ConfigService<Env, true>) {
    this.keyId = config.get('RAZORPAY_KEY_ID', { infer: true });
    this.secret = config.get('RAZORPAY_KEY_SECRET', { infer: true });
  }

  /** Online payment works only with both keys in .env. */
  get enabled() {
    return Boolean(this.keyId && this.secret);
  }

  /** The public key id the payment window needs. */
  get publicKey() {
    return this.keyId ?? '';
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
    if (!this.enabled) throw new ServiceUnavailableException({ code: 'NO_ONLINE_PAYMENT', message: 'Online payment is off right now. Choose cash on delivery.' });
    let res: Response;
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers: { Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.secret}`).toString('base64')}`, 'Content-Type': 'application/json' },
        body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(10_000), // never wait forever for the bank
      });
    } catch (error) {
      this.logger.warn(`${method} ${path} failed: ${(error as Error).message}`);
      throw new ServiceUnavailableException({ code: 'PAYMENT_UNREACHABLE', message: 'We couldn’t reach the payment service. Try again in a minute.' });
    }
    const data = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
    if (!res.ok) {
      this.logger.warn(`${method} ${path} → ${res.status}: ${data.error?.description ?? 'no description'}`);
      throw new ServiceUnavailableException({ code: 'PAYMENT_ERROR', message: 'The payment service said no. Try again, or choose cash on delivery.' });
    }
    return data;
  }

  /** A Razorpay order: what the payment window pays for. `receipt` is our order number. */
  createOrder(amount: number, receipt: string) {
    return this.call<{ id: string }>('POST', '/orders', { amount, currency: 'INR', receipt, notes: { order: receipt } });
  }

  /**
   * The payment window gives back a signature: HMAC-SHA256 of "razorpay order id|payment id" made with our secret.
   * Only Razorpay and we know the secret, so a matching signature proves the browser didn't make the payment up.
   */
  signatureOk(providerOrderId: string, paymentId: string, signature: string): boolean {
    if (!this.secret) return false;
    const expected = createHmac('sha256', this.secret).update(`${providerOrderId}|${paymentId}`).digest('hex');
    const given = Buffer.from(signature, 'utf8');
    const wanted = Buffer.from(expected, 'utf8');
    return given.length === wanted.length && timingSafeEqual(given, wanted); // same time for every answer: nothing to learn by guessing
  }

  getPayment(paymentId: string) {
    return this.call<RazorpayPayment>('GET', `/payments/${encodeURIComponent(paymentId)}`);
  }

  /** Every try to pay this Razorpay order. Used when the shopper closed the window or the page went away. */
  async paymentsOf(providerOrderId: string): Promise<RazorpayPayment[]> {
    const data = await this.call<{ items: RazorpayPayment[] }>('GET', `/orders/${encodeURIComponent(providerOrderId)}/payments`);
    return data.items ?? [];
  }

  /** An authorised payment is only a promise until it is captured: this takes the money. */
  capture(paymentId: string, amount: number) {
    return this.call<RazorpayPayment>('POST', `/payments/${encodeURIComponent(paymentId)}/capture`, { amount, currency: 'INR' });
  }

  /** Gives the whole amount back. */
  refund(paymentId: string, amount: number) {
    return this.call<{ id: string }>('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { amount });
  }
}
