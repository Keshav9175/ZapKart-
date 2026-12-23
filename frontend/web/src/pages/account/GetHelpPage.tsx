import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { isPlaced, type PlacedOrder } from '@/checkout/orders';
import { isActive } from '@/data/account';
import { arrivesBy, boughtLine, isLate, itemsIn, leftOf, moneyGoesTo, refundValue, upiError, when } from '@/data/order-rules';
import { categories, findCategory } from '@/data/shop';
import { problemInfo, problemsFor, type ProblemType } from '@/data/support';
import { OrderProgress } from '@/orders/OrderProgress';
import { ShopRequestRow } from '@/orders/ShopRequestRow';
import { useLeaveGuard } from '@/orders/useLeaveGuard';
import { useAccount } from '@/state/account-context';
import { AccountPage, Alert, Art, Button, ButtonLink, Card, Checkbox, ChoiceCard, EmptyState, Field, Input, NumberStepper, PhotoPicker, Photos, PlacedMark, ProductImage, RadioGroup, rupees, Segments, Textarea } from '@/zapkart';

type Step = 'problem' | 'status' | 'items' | 'details' | 'solution' | 'check';
type Wants = 'refund' | 'replacement';
const keyOf = (l: { productId: string; packId: string }) => `${l.productId}/${l.packId}`;

export function GetHelpPage() {
  const { id } = useParams();
  const { account } = useAccount();
  const navigate = useNavigate();
  const order = account?.orders.find((o) => o.id === id);
  if (!isPlaced(order) || order.unpaid) {
    return (
      <AccountPage title="Get help" linkAs={Link} backTo="/account/orders" backLabel="Back to your orders" deep>
        <EmptyState art={<Art name="no-orders" />} title="We can’t find this order" actions={<Button variant="primary" size="lg" onClick={() => navigate('/account/orders')}>See your orders</Button>} />
      </AccountPage>
    );
  }
  return <HelpForm key={order.id} order={order} />;
}

/** One question at a time. The step is in the address, so the browser's back button goes one step back. */
function HelpForm({ order }: { order: PlacedOrder }) {
  const { account, sendRequest } = useAccount();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [problem, setProblem] = useState<ProblemType>();
  const [units, setUnits] = useState<Record<string, number>>({});
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [wants, setWants] = useState<Wants>();
  const [upi, setUpi] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  /** Why it was not sent: no internet, or what the server said. */
  const [failed, setFailed] = useState('');
  const [sent, setSent] = useState<{ id: string; replyIn: string }>();
  const heading = useRef<HTMLHeadingElement>(null);
  const guard = useLeaveGuard(!sent && !sending && (!!text.trim() || photos.length > 0 || Object.keys(units).length > 0));

  const info = problem && problemInfo[problem];
  const withItems = !!info?.items;
  const steps: Step[] = ['problem'];
  if (problem === 'late' && isActive(order)) steps.push('status');
  if (withItems) steps.push('items');
  steps.push('details');
  if (withItems) steps.push('solution');
  steps.push('check');
  // After a refresh the answers are gone, so it starts again
  const index = problem ? Math.min(Math.max(0, Number(params.get('step') ?? 1) - 1), steps.length - 1) : 0;
  const step = steps[index];
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [index, sent]);

  const items = order.lines.map((l) => ({ ...l, left: leftOf(order, l) }));
  const chosen = items.filter((l) => units[keyOf(l)]).map((l) => ({ productId: l.productId, packId: l.packId, quantity: units[keyOf(l)], name: l.name }));
  const value = refundValue(order, chosen);
  const cash = order.payment === 'cod';
  const open = problem && account?.requests.find((r) => r.orderId === order.id && r.problem === problem && r.status !== 'solved');
  const mustWrite = problem === 'payment' || problem === 'other';
  const go = (to: number) => { setErrors({}); navigate(to === 0 ? '?' : `?step=${to + 1}`); };

  const next = () => {
    const wrong: Record<string, string> = {};
    if (step === 'problem' && !problem) wrong.problem = 'Choose what went wrong';
    if (step === 'items' && !chosen.length) wrong.items = 'Choose at least one item';
    if (step === 'details') {
      if (problem === 'damaged' && !photos.length) wrong.photos = 'Add a photo so we can see the problem';
      if (mustWrite && !text.trim()) wrong.text = 'Tell us what happened';
    }
    if (step === 'solution') {
      if (!wants) wrong.wants = 'Choose a refund or a replacement';
      if (wants === 'refund' && cash && upiError(upi)) wrong.upi = upiError(upi);
    }
    if (Object.keys(wrong).length) { setErrors(wrong); return; }
    if (step === 'check') void send();
    else go(index + 1);
  };

  const send = async () => {
    if (!problem || sending) return;
    if (!navigator.onLine) { setFailed('Check your internet connection, then try again.'); return; }
    setFailed('');
    setSending(true);
    const names = chosen.map((l) => `${l.name}${l.quantity > 1 ? ` × ${l.quantity}` : ''}`).join(', ');
    // Photos are made smaller and uploaded with the request (api/support)
    const request = sendRequest({
      orderId: order.id, problem,
      lines: chosen.map(({ productId, packId, quantity }) => ({ productId, packId, quantity })),
      wants: withItems ? wants : undefined,
      upi: withItems && wants === 'refund' && cash ? upi.trim() : undefined,
      text: text.trim() || (problem === 'late' ? 'My order is late.' : `${problemInfo[problem].label}: ${names}`),
      photos: photos.length ? photos : undefined,
    });
    await request.then(
      (r) => setSent({ id: r.id, replyIn: r.replyIn }),
      (e: unknown) => setFailed(e instanceof Error ? e.message : 'Try again in a moment.'),
    );
    setSending(false);
  };

  const page = (children: ReactNode) => (
    <AccountPage title={`Get help with ${order.id}`} linkAs={Link} backTo={`/account/orders/${order.id}`} backLabel="Back to the order" deep>
      <div className="mn-help-form mn-one-order">{children}</div>
      {guard}
    </AccountPage>
  );

  if (sent) {
    return page(
      <Card as="section">
        <div className="mn-help-done">
          <PlacedMark />
          <h2 ref={heading} tabIndex={-1}>Request {sent.id} sent</h2>
          <p>We reply within {sent.replyIn}.</p>
          <div className="mn-order-actions">
            <ButtonLink as={Link} variant="primary" to={`/account/requests/${sent.id}`}>See request</ButtonLink>
            <ButtonLink as={Link} to={`/account/orders/${order.id}`}>Back to order</ButtonLink>
          </div>
        </div>
      </Card>,
    );
  }

  const titles: Record<Step, string> = {
    problem: 'What went wrong?',
    status: isLate(order) ? `Sorry, it’s running late. It should arrive by ${arrivesBy(order)}` : `It’s on time. It arrives by ${arrivesBy(order)}`,
    items: 'Which items?',
    details: withItems ? 'Show us what happened' : 'Tell us more',
    solution: 'How can we fix it?',
    check: 'Check and send',
  };

  return page(
    <Card as="section">
      <div className="mn-card-body">
        <Segments value={index + 1} total={steps.length} label="Step" />
        <h2 ref={heading} tabIndex={-1}>{titles[step]}</h2>
        {step === 'problem' && <p>{[order.storeName, when(order.placedAt), itemsIn(order.lines)].filter(Boolean).join(' · ')}</p>}

        {step === 'problem' && (
          <>
            <Field group error={errors.problem}>
              <RadioGroup className="mn-choice-list" aria-label="Problem" value={problem ?? ''} onChange={(v) => { setProblem(v as ProblemType); setUnits({}); setWants(undefined); setErrors({}); }}>
                {problemsFor(order.status).map((p) => <ChoiceCard key={p} value={p} icon={problemInfo[p].icon} title={problemInfo[p].label} />)}
              </RadioGroup>
            </Field>
            {open && (
              <div className="mn-talk">
                <Alert tone="info" title="You already told us about this" text="Write to us there, so everything stays together." />
                <ul className="mn-rows"><ShopRequestRow request={open} /></ul>
              </div>
            )}
          </>
        )}

        {step === 'status' && <OrderProgress order={order} />}

        {step === 'items' && (
          <Field group error={errors.items}>
            <ul className="mn-help-items">
              {items.map((l) => {
                const key = keyOf(l);
                const { product } = boughtLine(l);
                const category = findCategory(product.categoryId) ?? categories[0];
                const on = !!units[key];
                const pick = (yes: boolean) => {
                  setErrors({});
                  setUnits(({ [key]: _was, ...rest }) => (yes ? { ...rest, [key]: 1 } : rest));
                };
                return (
                  <li key={key}>
                    <Checkbox id={`item-${key}`} aria-label={l.name} disabled={l.left <= 0} checked={on} onChange={(e) => pick(e.target.checked)} />
                    <ProductImage src={product.image} alt="" tint={category.tint} fallbackIcon={category.icon} dimmed={l.left <= 0} />
                    <label htmlFor={`item-${key}`}><strong className="u-truncate">{l.name}</strong><span>{l.left <= 0 ? 'Already taken care of' : `${l.pack} · ${l.quantity} ordered`}</span></label>
                    {on && l.left > 1 && <NumberStepper aria-label={`How many ${l.name}`} unitLabel={l.name} min={1} max={l.left} value={units[key]} onChange={(n) => setUnits((u) => ({ ...u, [key]: n }))} />}
                  </li>
                );
              })}
            </ul>
          </Field>
        )}

        {step === 'details' && (
          <>
            <Field label={mustWrite ? 'What happened?' : 'Note (optional)'} required={mustWrite} error={errors.text}>
              <Textarea rows={3} maxLength={400} value={text} onChange={(e) => { setText(e.target.value); setErrors({}); }} />
            </Field>
            {problem !== 'late' && (
              <Field label={problem === 'damaged' ? 'Photos' : 'Photos (optional)'} required={problem === 'damaged'} error={errors.photos}>
                <PhotoPicker value={photos} onChange={(p) => { setPhotos(p); setErrors({}); }} />
              </Field>
            )}
          </>
        )}

        {step === 'solution' && (
          <>
            <Field group error={errors.wants}>
              <RadioGroup className="mn-choice-list" aria-label="Refund or replacement" value={wants ?? ''} onChange={(v) => { setWants(v as Wants); setErrors({}); }}>
                <ChoiceCard value="refund" title={`Refund of ${rupees(value)}`} description={`To ${moneyGoesTo[order.payment]}, 1 to 3 days`} />
                <ChoiceCard value="replacement" title="Free replacement" description="The same items, sent again" />
              </RadioGroup>
            </Field>
            {wants === 'refund' && cash && (
              <Field label="Your UPI ID" required error={errors.upi} hint="You paid in cash, so we send the money by UPI.">
                <Input value={upi} placeholder="name@bank" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => { setUpi(e.target.value); setErrors({}); }} />
              </Field>
            )}
          </>
        )}

        {step === 'check' && (
          <>
            <dl className="mn-check-list">
              <div><dt>Problem</dt><dd>{info?.label}</dd></div>
              {chosen.length > 0 && <div><dt>Items</dt><dd>{chosen.map((l) => `${l.name} × ${l.quantity}`).join('\n')}</dd></div>}
              {text.trim() && <div><dt>Note</dt><dd>{text.trim()}</dd></div>}
              {photos.length > 0 && <div><dt>Photos</dt><dd><Photos photos={photos} /></dd></div>}
              {wants && withItems && <div><dt>You want</dt><dd>{wants === 'refund' ? `Refund of ${rupees(value)} to ${cash ? upi.trim() : moneyGoesTo[order.payment]}` : 'Free replacement'}</dd></div>}
            </dl>
            {failed && <Alert tone="danger" title="Your request was not sent" text={failed} />}
          </>
        )}

        <div className="mn-form-end">
          {index > 0 ? <Button disabled={sending} onClick={() => go(index - 1)}>Back</Button> : <span />}
          {step === 'problem' && open
            ? <ButtonLink as={Link} variant="primary" to={`/account/requests/${open.id}`}>See request</ButtonLink>
            : <Button variant="primary" loading={sending} onClick={next}>{step === 'check' ? 'Send request' : step === 'status' ? 'I still need help' : 'Continue'}</Button>}
        </div>
      </div>
    </Card>,
  );
}
