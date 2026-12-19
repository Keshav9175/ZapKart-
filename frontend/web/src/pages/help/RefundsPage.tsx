import { Link } from 'react-router';
import { AccountPage, ButtonLink } from '@/zapkart';

const rules = [
  ['Something is missing, wrong or not fresh', 'Open the order and press Get help. You can choose a refund or a free replacement. For damaged or not fresh items we need a photo.'],
  ['Cancelling an order', 'You can cancel until your order is packed. After that it is already on its way to you.'],
  ['When the money comes', 'Refunds take 1 to 3 days. They go back the same way you paid: UPI account, card or bank account.'],
  ['If you paid in cash', 'We ask for your UPI ID and send the money there.'],
  ['If you used a coupon', 'You get back what you paid for the item, after the coupon.'],
  ['Giving items back', 'You can hand an item back to the rider at the door. Later you don’t need to send anything back.'],
];

export function RefundsPage() {
  return (
    <AccountPage title="Returns and refunds" linkAs={Link} backTo="/help" backLabel="Back to Help" deep>
      <div className="mn-help">
        <div className="mn-rows">{rules.map(([title, text]) => <div key={title} className="mn-help-text"><h3>{title}</h3><p>{text}</p></div>)}</div>
        <div><ButtonLink as={Link} variant="primary" to="/account/orders">Get help with an order</ButtonLink></div>
      </div>
    </AccountPage>
  );
}
