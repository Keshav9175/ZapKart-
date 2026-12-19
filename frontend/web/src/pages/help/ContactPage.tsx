import { useState } from 'react';
import { Link } from 'react-router';
import { problemInfo, replyTime } from '@/data/support';
import { useLeaveGuard } from '@/orders/useLeaveGuard';
import { useAccount } from '@/state/account-context';
import { AccountPage, Alert, Button, ButtonLink, Card, ChoiceCard, Field, PlacedMark, RadioGroup, SettingRow, Textarea } from '@/zapkart';

type About = 'payment' | 'other';

/** Phone, email, and a message for anything that is not about an order. */
export function ContactPage() {
  const { account, logInFor, sendRequest } = useAccount();
  const [about, setAbout] = useState<About>('other');
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string>();
  const guard = useLeaveGuard(!sent && !!text.trim());
  const send = () => {
    if (!text.trim()) { setError('Tell us how we can help'); return; }
    setFailed(!navigator.onLine);
    if (!navigator.onLine) return;
    setSending(true);
    window.setTimeout(() => {
      setSent(sendRequest({ problem: about, lines: [], text: text.trim() }));
      setSending(false);
    }, 700);
  };
  return (
    <AccountPage title="Contact us" linkAs={Link} backTo="/help" backLabel="Back to Help" deep>
      <div className="mn-help">
        <div className="mn-rows">
          <SettingRow label="Fastest" value="About an order" action={<ButtonLink as={Link} variant="primary" to="/account/orders">Choose order</ButtonLink>} />
          <SettingRow label="Phone, 6 am to 11 pm" value={<a href="tel:18000000000">1800 000 0000</a>} />
          <SettingRow label="Email" value={<a href="mailto:help@zapkart.example">help@zapkart.example</a>} />
        </div>
        <section>
          <h2>Write to us about something else</h2>
          {!account ? (
            <div className="mn-rows"><SettingRow label="" value="Log in so we can answer you" action={<Button onClick={() => logInFor('/help/contact')}>Log in</Button>} /></div>
          ) : (
            <div className="mn-help-form mn-one-order">
              <Card as="section">
                {sent ? (
                  <div className="mn-help-done" role="status">
                    <PlacedMark />
                    <h2>Request {sent} sent</h2>
                    <p>We reply within {replyTime()}.</p>
                    <div className="mn-order-actions"><ButtonLink as={Link} variant="primary" to={`/account/requests/${sent}`}>See request</ButtonLink></div>
                  </div>
                ) : (
                  <div className="mn-card-body">
                    <Field label="What is it about?" group>
                      <RadioGroup className="mn-choice-list" value={about} onChange={(v) => setAbout(v as About)}>
                        {(['payment', 'other'] as const).map((p) => <ChoiceCard key={p} value={p} icon={problemInfo[p].icon} title={problemInfo[p].label} />)}
                      </RadioGroup>
                    </Field>
                    <Field label="Your message" required error={error}><Textarea rows={4} maxLength={400} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} /></Field>
                    {failed && <Alert tone="danger" title="Your message was not sent" text="Check your internet connection, then try again." />}
                    <div className="mn-form-end"><span /><Button variant="primary" loading={sending} onClick={send}>Send</Button></div>
                  </div>
                )}
              </Card>
            </div>
          )}
        </section>
      </div>
      {guard}
    </AccountPage>
  );
}
