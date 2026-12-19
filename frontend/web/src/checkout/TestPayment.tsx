import { FlaskConical } from 'lucide-react';
import { Button, IconBox, Modal, rupees } from '@/zapkart';

/**
 * How a payment can end. The real payment window has to report one of these.
 * soldout: the store could not keep an item while the shopper was paying.
 */
export type PaymentResult = 'success' | 'failed' | 'pending' | 'closed' | 'offline' | 'error' | 'soldout';

export interface PaymentWindowProps {
  open: boolean;
  amount: number;
  /** "UPI", "Net banking". */
  method: string;
  onResult: (result: PaymentResult) => void;
}

/**
 * Stands in for the real payment window. To connect a real one later, replace this file only:
 * take the amount, open the window, and call onResult once.
 */
export function TestPayment({ open, amount, method, onResult }: PaymentWindowProps) {
  return (
    <Modal open={open} onClose={() => onResult('closed')} size="sm" dismissible={false} title="Test payment" description="This is a prototype. No money is taken." icon={<IconBox size="lg" icon={FlaskConical} />}>
      <div className="mn-testpay-amount"><span>{method}</span><strong>{rupees(amount)}</strong></div>
      <div className="mn-testpay-actions">
        <Button variant="primary" size="lg" block onClick={() => onResult('success')}>Payment successful</Button>
        <Button size="lg" block onClick={() => onResult('failed')}>Payment failed</Button>
        <Button size="lg" block onClick={() => onResult('pending')}>Payment pending</Button>
      </div>
      <div className="mn-testpay-more" role="group" aria-label="Other cases">
        <span>Other cases</span>
        <Button size="sm" onClick={() => onResult('offline')}>No internet</Button>
        <Button size="sm" onClick={() => onResult('error')}>Error</Button>
        <Button size="sm" onClick={() => onResult('soldout')}>Item sold out</Button>
      </div>
    </Modal>
  );
}

/** Only for the prototype: decides how a pending payment ends. */
export function TestPendingEnd({ onEnd }: { onEnd: (paid: boolean) => void }) {
  return (
    <div className="mn-testpay-more mn-testpay-end" role="group" aria-label="Test payment">
      <span>Test payment: after one minute it succeeds, or choose now</span>
      <Button size="sm" onClick={() => onEnd(true)}>It succeeds</Button>
      <Button size="sm" onClick={() => onEnd(false)}>It fails</Button>
    </div>
  );
}
