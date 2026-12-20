import { useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Alert, Button, ButtonLink, Field, Input, Logo, PasswordInput } from '@/zapkart';
import { ApiError } from '@/api/client';
import { LoginScene } from '@admin/components/LoginScene';
import { State } from '@admin/components/States';
import * as auth from '@admin/api/auth';
import { useAuth } from '@admin/state/Session';

/** Pages a logged-out person can open. Every other address shows the login form. */
type Mode = 'login' | 'forgot' | 'invite' | 'reset';
const modeOf = (path: string): Mode =>
  path === '/forgot' ? 'forgot' : path === '/set-password' ? 'invite' : path === '/reset-password' ? 'reset' : 'login';

/** Turns an API error into a sentence for the top of the form. */
function problem(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.';
  switch (error.code) {
    case 'WRONG_LOGIN': return 'Email or password is wrong. Try again, or reset your password.';
    case 'ACCESS_OFF': return 'Your access is turned off. Ask your manager to turn it on.';
    default: return error.message; // offline, too many tries, link expired: the API's own words
  }
}

/** The page around every form: logo on the left, the illustration on the right. */
function AuthPage({ label, children }: { label: string; children: ReactNode }) {
  return (
    <main id="main" className="mn-auth adm-login">
      <section className="mn-auth-panel adm-login-panel" aria-label={label}>
        <span className="adm-login-logo"><Logo alt="ZapKart" size="lg" /><span className="adm-login-tag">Admin</span></span>
        <div className="mn-auth-card adm-login-card">{children}</div>
        <p className="adm-login-note">For ZapKart staff and store partners only.</p>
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

export function Login() {
  const { pathname } = useLocation();
  const mode = modeOf(pathname);
  if (mode === 'invite' || mode === 'reset') return <SetPassword mode={mode} />;
  return <LogInOrForgot forgot={mode === 'forgot'} />;
}

/** "Log in" and "Reset your password" (ask for the email link). */
function LogInOrForgot({ forgot }: { forgot: boolean }) {
  const { logIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; top?: string }>({});
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    // 1. Check the form here first, so obvious mistakes don't need a trip to the server
    const e: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Write your full work email.';
    if (!forgot && !password) e.password = 'Write your password.';
    setErrors(e);
    if (Object.keys(e).length) return;

    // 2. Ask the API
    setBusy(true);
    try {
      if (forgot) {
        await auth.forgotPassword(email);
        setSent(true);
      } else {
        // On success the app swaps this page for the dashboard by itself, at the address
        // that was opened (so a link to /orders lands on /orders after logging in).
        await logIn(email, password);
      }
    } catch (error) {
      setErrors({ top: problem(error) });
      setPassword('');
    } finally {
      setBusy(false);
    }
  };
  const type = (f: 'email' | 'password', v: string) => { if (f === 'email') setEmail(v); else setPassword(v); setErrors({}); };

  return (
    <AuthPage label={forgot ? 'Reset your password' : 'Log in'}>
      {sent ? (
        <State art="no-orders" title="Check your email" text={`If ${email.trim()} has an account, a link to set a new password is on its way. It works for 1 hour.`} actions={<ButtonLink as={Link} to="/" onClick={() => setSent(false)}>Back to log in</ButtonLink>} />
      ) : (
        <form className="adm-login-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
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
    </AuthPage>
  );
}

/**
 * Opened from an email link: /set-password?token=… (invite, first password)
 * or /reset-password?token=… (forgot password). Both ask for a new password twice.
 */
function SetPassword({ mode }: { mode: 'invite' | 'reset' }) {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [errors, setErrors] = useState<{ password?: string; again?: string; top?: string }>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(false);
  const invite = mode === 'invite';

  const submit = async () => {
    const e: typeof errors = {};
    const weak = auth.passwordProblem(password);
    if (weak) e.password = weak;
    else if (again !== password) e.again = 'The two passwords are not the same.';
    setErrors(e);
    if (Object.keys(e).length) return;

    setBusy(true);
    try {
      await (invite ? auth.acceptInvite(token, password) : auth.resetPassword(token, password));
      setDone(true);
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LINK_EXPIRED') setExpired(true);
      else setErrors({ top: problem(error) });
    } finally {
      setBusy(false);
    }
  };

  // The email link always has a token. Without one, the address was copied only in part.
  if (!token || expired) {
    return (
      <AuthPage label="Link not working">
        <State
          art="load-error"
          title={expired ? 'This link has expired' : 'This link is not complete'}
          text={invite
            ? (expired ? 'Invite links work for 7 days and only once. Ask your manager to send a new invite.' : 'Open the link from your invite email again, or ask your manager for a new invite.')
            : (expired ? 'Reset links work for 1 hour and only once. Ask for a new one.' : 'Open the link from the email again, or ask for a new one.')}
          actions={invite ? <ButtonLink as={Link} to="/">Go to log in</ButtonLink> : <ButtonLink as={Link} to="/forgot" variant="primary">Send a new link</ButtonLink>}
        />
      </AuthPage>
    );
  }

  return (
    <AuthPage label={invite ? 'Set your password' : 'Choose a new password'}>
      {done ? (
        <State
          art="all-done"
          title={invite ? 'You’re all set' : 'Password changed'}
          text={invite ? 'Your account is ready. Log in with your email and the password you just chose.' : 'You were logged out everywhere. Log in with your new password.'}
          actions={<ButtonLink as={Link} to="/" variant="primary">Go to log in</ButtonLink>}
        />
      ) : (
        <form className="adm-login-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <header className="adm-login-head">
            <h1>{invite ? 'Welcome to ZapKart' : 'Choose a new password'}</h1>
            <p>{invite ? 'Set a password to finish your account.' : 'You’ll be logged out on every device.'} Use at least 10 characters.</p>
          </header>
          {errors.top && <Alert tone="danger" title={errors.top} />}
          <Field label="New password" error={errors.password}><PasswordInput size="lg" autoComplete="new-password" value={password} onChange={(e) => { setPassword(e.target.value); setErrors({}); }} /></Field>
          <Field label="Type it again" error={errors.again}><PasswordInput size="lg" autoComplete="new-password" value={again} onChange={(e) => { setAgain(e.target.value); setErrors({}); }} /></Field>
          <Button type="submit" variant="primary" size="lg" block loading={busy}>{invite ? 'Set password' : 'Change password'}</Button>
          <Link className="adm-login-link adm-login-back" to="/">Back to log in</Link>
        </form>
      )}
    </AuthPage>
  );
}

/** An email link (invite, reset) opened while someone is already logged in on this browser. */
export function LinkWhileLoggedIn() {
  const { me, logOut } = useAuth();
  const { pathname } = useLocation();
  return (
    <State
      page art="no-access"
      title={`You’re logged in as ${me?.staff.name ?? 'someone'}`}
      text={pathname === '/forgot' ? 'Log out first to reset a password.' : 'This link is for setting a password. Log out first, then the link opens here.'}
      actions={<>
        <ButtonLink as={Link} to="/">Go to home</ButtonLink>
        {/* After logging out the address stays the same, so the password form opens right here */}
        <Button variant="primary" onClick={logOut}>Log out</Button>
      </>}
    />
  );
}
