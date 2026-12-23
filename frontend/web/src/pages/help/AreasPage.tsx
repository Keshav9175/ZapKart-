import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { storeFor, stores } from '@/data/shop';
import { AccountPage, Alert, Badge, Button, Field, Input, SettingRow, whenOpen } from '@/zapkart';

export function AreasPage() {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checked, setChecked] = useState<string>();
  const check = (e: FormEvent) => {
    e.preventDefault();
    const good = /^[1-9]\d{5}$/.test(pin);
    setError(good ? '' : 'Enter a 6-digit pincode');
    setChecked(good ? pin : undefined);
  };
  const store = checked ? storeFor(checked) : undefined;
  return (
    <AccountPage title="Delivery areas" linkAs={Link} backTo="/help" backLabel="Back to Help" deep>
      <div className="mn-help">
        <form className="mn-pin-check" onSubmit={check} noValidate>
          <Field label="Your pincode" error={error}><Input inputMode="numeric" maxLength={6} value={pin} placeholder={stores[0]?.pincodes[0] ?? '560038'} onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError(''); }} /></Field>
          <Button type="submit" variant="primary">Check</Button>
        </form>
        {checked && (
          <div aria-live="polite">
            {store
              ? <Alert tone="success" title={`Yes, we deliver to ${checked}`} text={store.open ? `From ${store.name}, in about ${store.etaMinutes} minutes.` : store.paused ? `From ${store.name}. It isn’t taking orders right now.` : `From ${store.name}. It opens at ${store.opensAt}.`} />
              : <Alert tone="warning" title={`We don’t deliver to ${checked} yet`} text="No ZapKart store is close enough." />}
          </div>
        )}
        <section>
          <h2>{stores.length === 1 ? 'Our store' : 'Our stores'}</h2>
          <div className="mn-rows">
            {stores.map((s) => <SettingRow key={s.id} label={`Pincodes ${s.pincodes.join(', ')}`} value={s.name} action={<Badge tone={s.open ? 'success' : 'neutral'}>{s.open ? `About ${s.etaMinutes} min` : whenOpen(s)}</Badge>} />)}
          </div>
        </section>
      </div>
    </AccountPage>
  );
}
