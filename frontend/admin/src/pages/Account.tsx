import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Alert, Button, ButtonLink, Field, Input, Logo, PasswordInput } from '@/zapkart';
import { LoginScene } from '@admin/components/LoginScene';
import { State } from '@admin/components/States';
import { useAdmin } from '@admin/state/AdminData';
import { useAuth } from '@admin/state/Session';

export function Login() {
  const { staff } = useAdmin();
  const { logIn } = useAuth();
  const { pathname } = useLocation();
  const go = useNavigate();
  const forgot = pathname === '/forgot';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; top?: string }>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const testEmail = staff.find((s) => s.roleId === 'super-admin' && s.status === 'active')?.email ?? '';

  const submit = () => {
    const e: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'Write your full work email.';
    if (!forgot && !password) e.password = 'Write your password.';
    setErrors(e);
    if (Object.keys(e).length) return;
    if (forgot) { setSent(true); return; }
    const who = staff.find((s) => s.email === email.trim().toLowerCase());
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      if (!who) setErrors({ top: 'Email or password is wrong. Try again, or reset your password.' });
      else if (who.status === 'off') setErrors({ top: 'Your access is turned off. Ask your manager to turn it on.' });
      else if (who.status === 'invited') setErrors({ top: 'You have an invite. Open the email we sent you and set a password first.' });
      else { logIn(who.id); go('/'); }
    }, 500);
  };
  const type = (f: 'email' | 'password', v: string) => { if (f === 'email') setEmail(v); else setPassword(v); setErrors({}); };
  const fillTest = () => { setEmail(testEmail); setPassword('prototype'); setErrors({}); };
  return (
    <main id="main" className="mn-auth adm-login">
      <section className="mn-auth-panel adm-login-panel" aria-label={forgot ? 'Reset your password' : 'Log in'}>
        <span className="adm-login-logo"><Logo alt="ZapKart" size="lg" /><span className="adm-login-tag">Admin</span></span>
        <div className="mn-auth-card adm-login-card">
          {sent ? (
            <State art="no-orders" title="Check your email" text={`If ${email} has an account, a link to set a new password is on its way.`} actions={<ButtonLink as={Link} to="/" onClick={() => setSent(false)}>Back to log in</ButtonLink>} />
          ) : (
            <form className="adm-login-form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
              <header className="adm-login-head">
                <h1>{forgot ? 'Reset your password' : 'Log in to your dashboard'}</h1>
                {forgot && <p>We’ll email you a link to set a new one.</p>}
              </header>
              {errors.top && <Alert tone="danger" title={errors.top} />}
              <Field label="Work email" error={errors.email}><Input size="lg" type="email" autoComplete="username" placeholder="you@store.com" value={email} onChange={(e) => type('email', e.target.value)} /></Field>
              {!forgot && (
                <div className="adm-login-pass">
                  <Field label="Password" error={errors.password}><PasswordInput size="lg" autoComplete="current-password" value={password} onChange={(e) => type('password', e.target.value)} /></Field>
                  <Link className="adm-login-link" to="/forgot">Forgot password?</Link>
                </div>
              )}
              <Button type="submit" variant="primary" size="lg" block loading={busy}>{forgot ? 'Send link' : 'Log in'}</Button>
              {forgot && <Link className="adm-login-link adm-login-back" to="/">Back to log in</Link>}
            </form>
          )}
        </div>
        <p className="adm-login-note">
          {forgot || sent ? 'Prototype: no email is sent.' : <>Prototype: any password works. <button type="button" onClick={fillTest}>Use the test account</button>, then switch roles from Preview.</>}
        </p>
      </section>

      <aside className="mn-auth-aside adm-login-aside" aria-hidden>
        <div className="adm-login-show">
          <LoginScene />
          <div className="adm-login-words">
            <p className="adm-login-title">Every store, one dashboard</p>
            <p className="adm-login-text">Pack orders, keep shelves stocked and track payouts, for one store or all of them.</p>
          </div>
        </div>
      </aside>
    </main>
  );
}
