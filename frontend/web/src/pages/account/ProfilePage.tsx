import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { isActive } from '@/data/account';
import { useAccount } from '@/state/account-context';
import {
  AccountPage, Button, cleanText, CodeForm, codeSentTo, ConfirmDialog, EmailField, emailError, focusFirstError, fullName, Modal, nameError, NameFields, phoneError, PhoneField, SettingRow, showPhone, Switch, useDiscard, useToast,
  type AccountUser,
} from '@/zapkart';

type Part = 'name' | 'phone' | 'email';
const titles: Record<Part, string> = { name: 'Edit your name', phone: 'Change mobile number', email: 'Change email' };
const saved: Record<Part, string> = { name: 'Name saved', phone: 'Mobile number changed', email: 'Email changed' };

interface EditDialogProps {
  /** What is being changed. Leave out to keep the dialog closed. */
  part?: Part;
  user: Required<AccountUser>;
  onClose: () => void;
  onSave: (next: Partial<AccountUser>, part: Part) => void;
}

/** One small dialog for each detail. A new mobile number or email is checked with a code first. */
function EditDialog({ part, user, onClose, onSave }: EditDialogProps) {
  const [was, setWas] = useState<Part>();
  const [shown, setShown] = useState<Part>('name');
  const [d, setD] = useState({ first: '', last: '', phone: '', email: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof d, string>>>({});
  const [asking, setAsking] = useState(false);
  if (part !== was) {
    setWas(part);
    if (part) {
      setShown(part);
      setD({ first: user.firstName, last: user.lastName, phone: '', email: '' });
      setErrors({});
      setAsking(false);
    }
  }
  const dirty = Boolean(part) && (shown === 'name' ? d.first !== user.firstName || d.last !== user.lastName : Boolean(d[shown].trim()));
  const { tryClose, confirm } = useDiscard(dirty, onClose);
  const change = (next: Partial<typeof d>) => {
    setD((prev) => ({ ...prev, ...next }));
    setErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(next).map((k) => [k, undefined])) }));
  };
  const save = () => {
    onSave(shown === 'name' ? { firstName: cleanText(d.first), lastName: cleanText(d.last) } : { [shown]: d[shown].trim() }, shown);
    onClose();
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = shown === 'name' ? { first: nameError(d.first, 'first'), last: nameError(d.last, 'last') }
      : shown === 'phone' ? { phone: phoneError(d.phone) ?? (d.phone === user.phone ? 'This is your number already' : undefined) }
      : { email: emailError(d.email) ?? (d.email.trim().toLowerCase() === user.email.toLowerCase() ? 'This is your email already' : undefined) };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return void focusFirstError(e.currentTarget);
    if (shown === 'name') save();
    else setAsking(true);
  };
  const contact = shown === 'phone' ? { phone: d.phone } : { email: d.email.trim() };

  return (
    <>
      <Modal open={Boolean(part)} onClose={tryClose} size="sm" title={asking ? 'Enter the code' : titles[shown]} description={asking ? codeSentTo(contact) : undefined}>
        {asking ? (
          <CodeForm action="Save" backLabel={shown === 'phone' ? 'Change number' : 'Change email'} onBack={() => setAsking(false)} onDone={save} />
        ) : (
          <form key={shown} className="mn-account-form" onSubmit={submit} noValidate>
            {shown === 'name' && <NameFields first={d.first} last={d.last} errors={errors} onChange={change} autoFocus />}
            {shown === 'phone' && <PhoneField label="New mobile number" value={d.phone} error={errors.phone} onChange={(phone) => change({ phone })} autoFocus />}
            {shown === 'email' && <EmailField label="New email" value={d.email} error={errors.email} onChange={(email) => change({ email })} autoFocus />}
            <Button type="submit" variant="primary" size="lg" block>{shown === 'name' ? 'Save' : 'Continue'}</Button>
          </form>
        )}
      </Modal>
      {confirm}
    </>
  );
}

export function ProfilePage() {
  const { account, updateUser, setOffers, logOut } = useAccount();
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
        <SettingRow label="Name" value={fullName(user)} action={edit('name', 'Edit name')} />
        <SettingRow label="Mobile number" value={showPhone(user.phone)} action={edit('phone', 'Change mobile number')} />
        <SettingRow label="Email" value={user.email} action={edit('email', 'Change email')} />
      </div>
      <div className="mn-rows">
        <Switch size="lg" className="mn-setting" label="Offer messages" description="Order updates are always on." checked={account.offers} onChange={(e) => setOffers(e.target.checked)} />
      </div>
      <Button variant="ghost" className="mn-quiet-danger" onClick={() => setDeleting(true)}>Delete account</Button>

      <EditDialog part={part} user={user} onClose={() => setPart(undefined)} onSave={(next, p) => { updateUser(next); toast({ title: saved[p] }); }} />
      <Modal
        open={deleting && moving} onClose={() => setDeleting(false)} size="sm" role="alertdialog" title="You can’t delete your account yet"
        description="You have an order on its way. Try again after it arrives." footer={<Button variant="primary" onClick={() => setDeleting(false)}>OK</Button>}
      />
      <ConfirmDialog
        open={deleting && !moving} onClose={() => setDeleting(false)} icon={Trash2} title="Delete your account?"
        text="Your profile, addresses, orders and requests will be removed. This can’t be undone." confirm="Delete account" cancel="Keep account"
        onConfirm={() => { logOut(); toast({ title: 'Account deleted' }); }}
      />
    </AccountPage>
  );
}
