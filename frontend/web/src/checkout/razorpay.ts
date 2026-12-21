/**
 * Razorpay's payment window (TEST mode while ZapKart is a learning project).
 * Razorpay draws the window itself, so card and UPI details never touch our page or our server.
 * Our server only checks the signature it sends back (see the backend's razorpay.service.ts).
 */
import type { PaymentStart } from '@/api/account';
import type { PaymentWay } from '@/zapkart';

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';

interface RazorpayResponse { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
interface RazorpayWindow { open: () => void; on: (event: 'payment.failed', handler: () => void) => void }
declare global {
  interface Window { Razorpay?: new (options: object) => RazorpayWindow }
}

let loading: Promise<void> | undefined;
/** Razorpay's script, loaded once, only when someone pays online. */
function loadScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = SCRIPT;
    tag.async = true;
    tag.onload = () => resolve();
    tag.onerror = () => { loading = undefined; tag.remove(); reject(new Error('The payment page could not be loaded. Check your internet and try again.')); };
    document.head.append(tag);
  });
  return loading;
}

/** How the window ended. `failed`: the bank said no at least once before the window was closed. */
export type PaymentOutcome =
  | { paid: true; providerOrderId: string; paymentId: string; signature: string }
  | { paid: false; reason: 'closed' | 'failed' };

export async function payWithRazorpay(start: PaymentStart, order: { id: string; method: PaymentWay; name: string; email: string; phone: string }): Promise<PaymentOutcome> {
  await loadScript();
  return new Promise((resolve) => {
    let failedOnce = false;
    const window_ = new window.Razorpay!({
      key: start.keyId,
      amount: start.amount,
      currency: start.currency,
      order_id: start.providerOrderId,
      name: 'ZapKart',
      description: `Order ${order.id}`,
      prefill: { name: order.name, email: order.email, contact: order.phone, ...(order.method !== 'cod' && { method: order.method }) },
      theme: { color: '#02854d' }, // the shop's green (--brand-600)
      // Paid: Razorpay hands back proof that our server checks
      handler: (r: RazorpayResponse) => resolve({ paid: true, providerOrderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      modal: { ondismiss: () => resolve({ paid: false, reason: failedOnce ? 'failed' : 'closed' }), confirm_close: true },
      retry: { enabled: true },
    });
    // The window stays open after a failed try, so the shopper can try another way
    window_.on('payment.failed', () => { failedOnce = true; });
    window_.open();
  });
}
