import { useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Paperclip } from 'lucide-react';
import { isPlaced } from '@/checkout/orders';
import { dayOf, fixText, timeOf, when } from '@/data/order-rules';
import { problemInfo, requestStatusInfo } from '@/data/support';
import { useLeaveGuard } from '@/orders/useLeaveGuard';
import { useAccount } from '@/state/account-context';
import { AccountPage, Art, Badge, Button, Card, Chat, ChatDay, Composer, EmptyState, FixRow, Message, PhotoPicker, useToast } from '@/zapkart';

export function RequestPage() {
  const { id } = useParams();
  const { account, replyTo } = useAccount();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const guard = useLeaveGuard(!!text.trim() || photos.length > 0);
  const request = account?.requests.find((r) => r.id === id);
  // The newest message is always in view. Only the messages move, never the page.
  const log = useRef<HTMLDivElement>(null);
  const count = request?.messages.length;
  useLayoutEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [id, count, photos.length]);
  const page = { linkAs: Link, backTo: '/account/requests', backLabel: 'Back to support requests', deep: true };
  if (!request) {
    return <AccountPage title="Request not found" {...page}><EmptyState art={<Art name="no-results" />} title="We can’t find this request" actions={<Button variant="primary" size="lg" onClick={() => navigate('/account/requests')}>See your requests</Button>} /></AccountPage>;
  }
  const found = account?.orders.find((o) => o.id === request.orderId);
  const order = isPlaced(found) ? found : undefined;
  // The newest one counts: a declined refund can be followed by a new one
  // Every refund or replacement made for this request (one request can get both)
  const fixes = order?.fixes?.filter((f) => f.requestId === request.id) ?? [];
  const status = requestStatusInfo[request.status];
  const solved = request.status === 'solved';
  const last = request.messages[request.messages.length - 1];

  // The text stays in the box until the server has it, so nothing is lost if sending fails
  const send = async (said: string) => {
    if (!navigator.onLine) { toast({ title: 'Your message was not sent', text: 'Check your internet connection, then try again.' }); return; }
    if (busy) return;
    setBusy(true);
    try {
      await replyTo(request.id, said, photos.length ? photos : undefined);
      setText('');
      setPhotos([]);
      if (solved) toast({ title: 'Your request is open again' });
    } catch (error) {
      toast({ title: 'Your message was not sent', text: error instanceof Error ? error.message : 'Try again in a moment.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccountPage title={problemInfo[request.problem].label} action={<Badge tone={status.tone}>{status.label}</Badge>} {...page}>
      <div className="mn-one-order">
        <dl className="mn-rows mn-request-facts">
          <div><dt>Request</dt><dd>{request.id}</dd></div>
          {order && <div><dt>Order</dt><dd><Link to={`/account/orders/${order.id}`}>{order.id}</Link></dd></div>}
          <div><dt>Sent</dt><dd>{when(request.createdAt)}</dd></div>
        </dl>
        {order && fixes.length > 0 && <div className="mn-rows">{fixes.map((f) => <FixRow key={f.id} {...fixText(order, f)} />)}</div>}
        <Card as="section" title="Messages" titleAs="h2">
          <div className="mn-conversation">
            <div ref={log} className="mn-conversation-log" tabIndex={0} role="group" aria-label="Messages">
            <Chat>
              {request.messages.flatMap((m, i) => {
                const mine = m.from === 'shopper';
                return [
                  ...(i === 0 || dayOf(m.at) !== dayOf(request.messages[i - 1].at) ? [<ChatDay key={`d${i}`}>{dayOf(m.at)}</ChatDay>] : []),
                  <Message key={i} from={mine ? 'out' : 'in'} author={mine ? undefined : m.by} photos={m.photos} meta={mine ? timeOf(m.at) : `${m.by}, ${timeOf(m.at)}`}>{m.text}</Message>,
                ];
              })}
              {!solved && last.from === 'shopper' && <ChatDay>We reply within {request.replyIn}</ChatDay>}
            </Chat>
            </div>
            <Composer
              value={text} onChange={setText} onSend={send} maxRows={4} ready={photos.length > 0} label="Your message" placeholder={solved ? 'Still not right? Write to open it again' : 'Write a message'}
              attachments={photos.length > 0 ? <PhotoPicker value={photos} onChange={setPhotos} /> : undefined}
              tools={<Button size="sm" variant="ghost" iconOnly icon={Paperclip} aria-label="Add photos" disabled={photos.length > 0} onClick={() => file.current?.click()} />}
            />
            <input
              ref={file} type="file" accept="image/*" multiple hidden
              onChange={(e) => {
                setPhotos([...(e.target.files ?? [])].filter((f) => f.type.startsWith('image/')).slice(0, 4).map((f) => URL.createObjectURL(f)));
                e.target.value = '';
              }}
            />
          </div>
        </Card>
      </div>
      {guard}
    </AccountPage>
  );
}
