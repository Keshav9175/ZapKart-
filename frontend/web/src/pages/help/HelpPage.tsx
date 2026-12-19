import { Link } from 'react-router';
import { Mail, MapPin, RotateCcw } from 'lucide-react';
import { isPlaced } from '@/checkout/orders';
import { isActive } from '@/data/account';
import { faqs } from '@/data/shop';
import { ShopOrderRow } from '@/orders/ShopOrderRow';
import { useAccount } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { Accordion, AccordionGroup, AccountPage, Button, ButtonLink, SettingRow } from '@/zapkart';

const orderFaqs = [
  { id: 'where', question: 'Where is my order?', answer: 'Open Your orders and press Track. You see each step and the time it should arrive.' },
  { id: 'cancel', question: 'Can I cancel my order?', answer: 'Yes, until it is packed. Open the order and press Cancel order. If you paid online, the money goes back by itself.' },
  { id: 'money', question: 'When do I get my refund?', answer: 'In 1 to 3 days, the same way you paid. If you paid in cash, we send it to your UPI account.' },
];

export function HelpPage() {
  const { account, logInFor } = useAccount();
  const { store } = useShop();
  const shopFaqs = faqs(store).filter((f) => ['return', 'time', 'cost'].includes(f.id));
  const orders = (account?.orders ?? []).filter(isPlaced).filter((o) => !o.unpaid && !o.checking).sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || b.placedAt - a.placedAt);
  return (
    <AccountPage title="Help" linkAs={Link} backTo={account ? '/account' : undefined}>
      <div className="mn-help">
        <section>
          <h2>Common questions</h2>
          <AccordionGroup exclusive className="mn-rows">
            {[...orderFaqs, ...shopFaqs].map((f, i) => <Accordion key={f.id} title={f.question} defaultOpen={i === 0}>{f.answer}</Accordion>)}
          </AccordionGroup>
        </section>
        {(!account || orders.length > 0) && (
          <section>
            <h2>Get help with an order</h2>
            {account
              ? <ul className="mn-rows">{orders.slice(0, 3).map((o) => <ShopOrderRow key={o.id} order={o} action={<ButtonLink as={Link} to={`/account/orders/${o.id}/help`} aria-label={`Get help with ${o.id}`}>Get help</ButtonLink>} />)}</ul>
              : <div className="mn-rows"><SettingRow label="" value="Log in to choose an order" action={<Button variant="primary" onClick={() => logInFor('/account/orders')}>Log in</Button>} /></div>}
            {orders.length > 3 && <ButtonLink as={Link} variant="ghost" to="/account/orders" className="mn-help-all">See all orders</ButtonLink>}
          </section>
        )}
        <section>
          <h2>More help</h2>
          <ul className="mn-rows mn-account-links">
            <li><Link to="/help/contact"><Mail aria-hidden /><span>Contact us</span></Link></li>
            <li><Link to="/help/refunds"><RotateCcw aria-hidden /><span>Returns and refunds</span></Link></li>
            <li><Link to="/help/areas"><MapPin aria-hidden /><span>Delivery areas</span></Link></li>
          </ul>
        </section>
      </div>
    </AccountPage>
  );
}
