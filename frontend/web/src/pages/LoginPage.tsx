import { useRef } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { requestCode, verifyCode, type CodeRequest, type Customer } from '@/api/auth';
import { ApiError } from '@/api/client';
import { heroSlides } from '@/data/shop';
import { onAccountPage, useAccount, type LogInState } from '@/state/account-context';
import { useShop } from '@/state/shop-context';
import { AccountForm, Art, Button, Logo, type AccountMode, type AccountRequest, type AccountUser } from '@/zapkart';

/** Only pages of this site, and never the log in pages themselves. */
const sitePath = (path: string | null | undefined) =>
  path && path.startsWith('/') && !path.startsWith('//') && !/^\/(login|signup)(\/|\?|$)/.test(path) ? path : undefined;

/** What the form collected, in the shape the API wants. */
const toCodeRequest = ({ mode, contact, user }: AccountRequest): CodeRequest =>
  mode === 'signup'
    ? { mode, firstName: user.firstName ?? '', lastName: user.lastName ?? '', phone: user.phone ?? '', email: user.email ?? '' }
    : contact.phone
      ? { mode, phone: contact.phone }
      : { mode, email: contact.email ?? '' };

/** Only while developing: a reminder that the backend terminal shows the code too. */
const DEV_HINT = import.meta.env.DEV ? 'Development: the code is also printed in the backend terminal.' : undefined;

/** Log in and sign up on a page of their own. Afterwards the shopper goes back to where they were, or on to the page they asked for. */
export function LoginPage({ mode }: { mode: AccountMode }) {
  const { account, enter } = useAccount();
  const { store, openLocation } = useShop();
  const navigate = useNavigate();
  const { search, state, key } = useLocation();
  // Asked for by a page that needs an account: checkout, orders.
  const next = sitePath(new URLSearchParams(search).get('next'));
  // The page the shopper was on when they pressed log in.
  const from = sitePath((state as LogInState | null)?.from);
  const goTo = next ?? from ?? '/';
  const [slide] = heroSlides(store);
  // The last details a code was sent for, where it went, and the shopper the API gave back.
  const lastSent = useRef<string | undefined>(undefined);
  const lastSentTo = useRef('');
  const customer = useRef<Customer>(undefined);

  // Step 1 (API): email the code. Gives back where it went, to show on the code screen.
  const sendCode = async (request: AccountRequest) => {
    const body = toCodeRequest(request);
    const key = JSON.stringify(body);
    try {
      const { sentTo } = await requestCode(body);
      lastSent.current = key;
      lastSentTo.current = sentTo;
      return sentTo;
    } catch (error) {
      // Went back and pressed Continue again with the same details: the code sent a moment ago still works.
      if (error instanceof ApiError && error.code === 'TOO_SOON' && lastSent.current === key) return lastSentTo.current;
      throw error;
    }
  };
  // Step 2 (API): check the code. The API logs the shopper in and gives them back.
  const checkCode = async (request: AccountRequest, code: string): Promise<AccountUser> => {
    const who = await verifyCode(toCodeRequest(request), code);
    customer.current = who;
    return { firstName: who.firstName, lastName: who.lastName, phone: who.phone, email: who.email };
  };

  // Already logged in: nothing to do here. Right after logging in this sends the shopper the same way.
  if (account) return <Navigate to={goTo} replace />;

  const done = (_user: AccountUser, how: AccountMode) => {
    if (!customer.current) return;
    enter(customer.current, how);
    // The log in page leaves the history, so Back does not return to it.
    navigate(goTo, { replace: true });
    // Someone who asked for a page goes there. Everyone else is asked where to deliver.
    if (!next && !onAccountPage(goTo)) openLocation();
  };
  const switchMode = (to: AccountMode) => navigate({ pathname: `/${to}`, search }, { replace: true, state });
  const back = () => (key === 'default' ? navigate(from ?? '/', { replace: true }) : navigate(-1));

  return (
    <main id="main" className="mn-auth zk-login">
      <section className="mn-auth-panel zk-login-panel" aria-label={mode === 'signup' ? 'Sign up' : 'Log in'}>
        <div className="zk-login-top">
          <Button variant="ghost" size="lg" icon={ArrowLeft} className="zk-login-back" onClick={back}>Back to shop</Button>
        </div>
        <div className="mn-auth-card zk-login-card">
          <Link to="/" className="zk-login-logo"><Logo size="lg" alt="ZapKart home" /></Link>
          <AccountForm mode={mode} onModeChange={switchMode} onDone={done} sendCode={sendCode} checkCode={checkCode} codeHint={DEV_HINT} />
        </div>
      </section>

      <aside className="mn-auth-aside zk-login-aside">
        <div className="zk-login-show">
          <Art name="bag-filling" className="zk-login-art" />
          <div className="zk-login-words">
            <h2 className="zk-login-title">{slide.title}</h2>
            <p>{slide.text}</p>
          </div>
        </div>
      </aside>
    </main>
  );
}
