import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { ApiError } from '@/api/client';
import { sendContactCode } from '@/api/profile';
import { isActive, type Shopper } from '@/data/account';
import { useAccount } from '@/state/account-context';
import {
  AccountPage, Alert, AvatarUpload, Button, cleanText, CodeForm, ConfirmDialog, EmailField, emailError, focusFirstError, fullName, Modal, nameError, NameFields, phoneError, PhoneField, SettingRow, showPhone, Switch, useDiscard, useToast,
} from '@/zapkart';

type Part = 'name' | 'phone' | 'email';
const titles: Record<Part, string> = { name: 'Edit your name', phone: 'Change mobile number', email: 'Change email' };
/** Only while developing: a reminder that the backend terminal shows the code too. */
const DEV_HINT = import.meta.env.DEV ? 'Development: the code is also printed in the backend terminal.' : undefined;
const saved: Record<Part, string> = { name: 'Name saved', phone: 'Mobile number changed', email: 'Email changed' };

interface EditDialogProps {
  /** What is being changed. Leave out to keep the dialog closed. */
  part?: Part;
  user: Shopper;
  onClose: () => void;
  /** Told once the change is saved on the server. */
  onSaved: (part: Part) => void;
}

/** One small dialog for each detail. A new mobile number or email is checked with a code first. */
function EditDialog({ part, user, onClose, onSaved }: EditDialogProps) {
  const { saveName, saveContact } = useAccount();
  const [was, setWas] = useState<Part>();
  const [shown, setShown] = useState<Part>('name');
  const [d, setD] = useState({ first: '', last: '', phone: '', email: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof d, string>>>({});
  /** Where the code went ("ke•••@gmail.com"). Set: the code is being asked for. */
  const [sentTo, setSentTo] = useState<string>();
  /** The number or email the last code was for, so going back and pressing Continue again doesn't need a new one. */
  const [last, setLast] = useState<{ value: string; sentTo: string }>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  if (part !== was) {
    setWas(part);
    if (part) {
      setShown(part);
      setD({ first: user.firstName, last: user.lastName, phone: '', email: '' });
      setErrors({});
      setSentTo(undefined);
      setLast(undefined);
      setProblem(undefined);
      setBusy(false);
    }
  }
  const dirty = Boolean(part) && (shown === 'name' ? d.first !== user.firstName || d.last !== user.lastName : Boolean(d[shown].trim()));
  const { tryClose, confirm } = useDiscard(dirty, onClose);
  const change = (next: Partial<typeof d>) => {
    setProblem(undefined);
    setD((prev) => ({ ...prev, ...next }));
    setErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(next).map((k) => [k, undefined])) }));
  };
  const contact = shown === 'phone' ? { phone: d.phone } : { email: d.email.trim().toLowerCase() };
  const value = Object.values(contact)[0];
  const done = () => { onSaved(shown); onClose(); };
  /** Under the field it belongs to, or above the button. */
  const failed = (error: unknown) => {
    const text = error instanceof Error ? error.message : 'Something went wrong. Try again.';
    const field = error instanceof ApiError ? ({ firstName: 'first', lastName: 'last', phone: 'phone', email: 'email' } as const)[error.field ?? ''] : undefined;
    if (field) setErrors({ [field]: text });
    else setProblem(text);
  };
  const askCode = async () => {
    try {
      const sent = await sendContactCode(contact);
      setLast({ value, sentTo: sent.sentTo });
      setSentTo(sent.sentTo);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'TOO_SOON' && last && last.value === value) return setSentTo(last.sentTo);
      throw error;
    }
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = shown === 'name' ? { first: nameError(d.first, 'first'), last: nameError(d.last, 'last') }
      : shown === 'phone' ? { phone: phoneError(d.phone) ?? (d.phone === user.phone ? 'This is your number already' : undefined) }
      : { email: emailError(d.email) ?? (d.email.trim().toLowerCase() === user.email.toLowerCase() ? 'This is your email already' : undefined) };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return void focusFirstError(e.currentTarget);
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    const work = shown === 'name' ? saveName({ firstName: cleanText(d.first), lastName: cleanText(d.last) }).then(done) : askCode();
    work.catch(failed).finally(() => setBusy(false));
  };

  return (
    <>
      <Modal open={Boolean(part)} onClose={tryClose} size="sm" title={sentTo ? 'Enter the code' : titles[shown]} description={sentTo ? `We sent a 6-digit code to ${sentTo}` : undefined}>
        {sentTo ? (
          <CodeForm
            action="Save" backLabel={shown === 'phone' ? 'Change number' : 'Change email'} onBack={() => setSentTo(undefined)}
            onCheck={(code) => saveContact(contact, code)} onDone={done} onResend={askCode} hint={DEV_HINT}
          />
        ) : (
          <form key={shown} className="mn-account-form" onSubmit={submit} noValidate>
            {shown === 'name' && <NameFields first={d.first} last={d.last} errors={errors} onChange={change} autoFocus />}
            {shown === 'phone' && <PhoneField label="New mobile number" value={d.phone} error={errors.phone} onChange={(phone) => change({ phone })} autoFocus />}
            {shown === 'email' && <EmailField label="New email" value={d.email} error={errors.email} onChange={(email) => change({ email })} autoFocus />}
            {shown === 'phone' && <p className="zk-profile-note">We’ll send a code to {user.email} to make sure it’s you.</p>}
            {problem && <Alert tone="danger" title={problem} />}
            <Button type="submit" variant="primary" size="lg" block loading={busy}>{shown === 'name' ? 'Save' : 'Continue'}</Button>
          </form>
        )}
      </Modal>
      {confirm}
    </>
  );
}

export function ProfilePage() {
  const { account, savePhoto, setOffers, deleteAccount } = useAccount();
  const { toast } = useToast();
  const [part, setPart] = useState<Part>();
  const [deleting, setDeleting] = useState(false);
  if (!account) return null;
  const { user } = account;
  const moving = account.orders.some(isActive);
  const edit = (p: Part, label: string) => <Button onClick={() => setPart(p)} aria-label={label}>{p === 'name' ? 'Edit' : 'Change'}</Button>;

  return (
    <AccountPage title="Profile" linkAs={Link} backTo="/account">
      <div className="mn-rows">
        <AvatarUpload
          name={fullName(user)} src={user.photo}
          onUpload={async (photo) => { await savePhoto(photo); toast({ title: 'Photo saved' }); }} onRemove={async () => { await savePhoto(null); toast({ title: 'Photo removed' }); }}
        />
        <SettingRow label="Name" value={fullName(user)} action={edit('name', 'Edit name')} />
        <SettingRow label="Mobile number" value={showPhone(user.phone)} action={edit('phone', 'Change mobile number')} />
        <SettingRow label="Email" value={user.email} action={edit('email', 'Change email')} />
      </div>
      <div className="mn-rows">
        <Switch size="lg" className="mn-setting" label="Offer messages" description="Order updates are always on." checked={account.offers} onChange={(e) => void setOffers(e.target.checked)} />
      </div>
      <Button variant="ghost" className="mn-quiet-danger" onClick={() => setDeleting(true)}>Delete account</Button>

      <EditDialog part={part} user={user} onClose={() => setPart(undefined)} onSaved={(p) => toast({ title: saved[p] })} />
      <Modal
        open={deleting && moving} onClose={() => setDeleting(false)} size="sm" role="alertdialog" title="You can’t delete your account yet"
        description="You have an order on its way. Try again after it arrives." footer={<Button variant="primary" onClick={() => setDeleting(false)}>OK</Button>}
      />
      <ConfirmDialog
        open={deleting && !moving} onClose={() => setDeleting(false)} icon={Trash2} title="Delete your account?"
        text="Your profile, addresses, cart and help messages will be removed, and your name comes off your reviews. The shop keeps past orders for its accounts, without your details. This can’t be undone." confirm="Delete account" cancel="Keep account"
        onConfirm={() => {
          deleteAccount().then(
            () => toast({ title: 'Account deleted' }),
            (error: unknown) => toast({ title: 'Your account wasn’t deleted', text: error instanceof Error ? error.message : 'Try again in a moment.' }),
          );
        }}
      />
    </AccountPage>
  );
}
