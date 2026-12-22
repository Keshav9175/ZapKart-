import { useEffect, useRef, useState, type FormEvent, type HTMLAttributes, type ReactNode } from 'react';
import { LogOut, User } from 'lucide-react';
import type { IconType } from '../core/types';
import { cx } from '../core/utils';
import { Badge } from '../data/Badge';
import { Field } from '../forms/Field';
import { Input, InputGroup } from '../forms/Input';
import { OTPInput } from '../forms/OTPInput';
import { Dropdown, Menu, MenuItem, MenuSeparator } from '../navigation/Menu';
import { Tooltip } from '../navigation/Tooltip';
import { Modal } from '../overlays/Modal';
import { useDiscard } from '../overlays/useDiscard';
import { Button } from '../primitives/Button';
import { cleanText, emailError, fullName, hideContact, isEmail, isPhone, nameError, phoneDigits, phoneError, showPhone, type AccountUser, type Contact } from './contact';

export type AccountMode = 'login' | 'signup';

/** A page of the account. Used by the menu under the person icon and by the menu on the account pages. */
export interface AccountLink {
  to: string;
  label: string;
  icon: IconType;
  /** Small note beside it: "On the way". */
  badge?: string;
}

/* ---------------------------------------------------------- AccountButton */

export interface AccountButtonProps extends HTMLAttributes<HTMLDivElement> {
  /** The person who is logged in. Leave out when nobody is. */
  user?: AccountUser;
  /** Pages in the menu. */
  links?: AccountLink[];
  /** Where the name at the top goes. */
  profileTo?: string;
  onOpen?: (to: string) => void;
  /** Nobody is logged in and the icon was pressed: open the log in dialog. */
  onLogIn: () => void;
  onLogOut: () => void;
}

/** Person icon in the header. Opens log in, or the account menu once someone is logged in. */
export function AccountButton({ user, links = [], profileTo = '/account/profile', onOpen, onLogIn, onLogOut, className, ...rest }: AccountButtonProps) {
  const ref = useRef<HTMLDivElement>(null);
  const loggedIn = Boolean(user);
  const before = useRef(loggedIn);
  // Logging in or out swaps the button, so put keyboard focus on the new one.
  useEffect(() => {
    if (before.current === loggedIn) return;
    before.current = loggedIn;
    ref.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [loggedIn]);

  return (
    <div ref={ref} className={cx('mn-account', className)} {...rest}>
      {user ? (
        <Dropdown
          align="end"
          trigger={<Button size="lg" variant="ghost" iconOnly icon={User} className="mn-header-icon is-on" aria-label={`Account: ${fullName(user)}`} />}
        >
          <Menu aria-label="Account" className="mn-account-menu">
            <MenuItem className="mn-account-me" aria-label={`Profile of ${fullName(user)}`} onClick={() => onOpen?.(profileTo)}>
              <span>{fullName(user)}</span>
              <small>{user.phone ? showPhone(user.phone) : user.email}</small>
            </MenuItem>
            <MenuSeparator />
            {links.map((l) => (
              <MenuItem key={l.to} icon={l.icon} onClick={() => onOpen?.(l.to)}>
                {l.label}
                {l.badge && <Badge tone="primary">{l.badge}</Badge>}
              </MenuItem>
            ))}
            {links.length > 0 && <MenuSeparator />}
            <MenuItem icon={LogOut} onClick={onLogOut}>Log out</MenuItem>
          </Menu>
        </Dropdown>
      ) : (
        <Tooltip label="Log in or sign up" position="bottom">
          <Button size="lg" variant="ghost" iconOnly icon={User} className="mn-header-icon" aria-label="Log in or sign up" onClick={onLogIn} />
        </Tooltip>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- Fields */

/** Goes to the first wrong field after pressing the button. */
export const focusFirstError = (form: HTMLElement) => window.setTimeout(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);

export interface NameFieldsProps {
  first: string;
  last: string;
  onChange: (next: { first?: string; last?: string }) => void;
  errors: { first?: string; last?: string };
  autoFocus?: boolean;
}

/** First and last name: side by side, or one below the other on small screens. */
export function NameFields({ first, last, onChange, errors, autoFocus }: NameFieldsProps) {
  return (
    <div className="mn-name-fields">
      <Field label="First name" error={errors.first}>
        <Input size="lg" autoFocus={autoFocus} data-autofocus={autoFocus || undefined} autoComplete="given-name" maxLength={40} value={first} onChange={(e) => onChange({ first: e.target.value })} />
      </Field>
      <Field label="Last name" error={errors.last}>
        <Input size="lg" autoComplete="family-name" maxLength={40} value={last} onChange={(e) => onChange({ last: e.target.value })} />
      </Field>
    </div>
  );
}

export interface ContactFieldProps {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  label?: string;
  autoFocus?: boolean;
  size?: 'md' | 'lg';
}

/** Indian mobile number. Pasting it with +91, spaces or dashes works too. */
export function PhoneField({ value, onChange, error, label = 'Mobile number', autoFocus, size = 'lg' }: ContactFieldProps) {
  return (
    <Field label={label} error={error}>
      <InputGroup before="+91" wrapperClassName={size === 'lg' ? 'mn-affix--lg' : undefined} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number" autoFocus={autoFocus} data-autofocus={autoFocus || undefined} value={value} onChange={(e) => onChange(phoneDigits(e.target.value))} />
    </Field>
  );
}

export function EmailField({ value, onChange, error, label = 'Email', autoFocus, size = 'lg' }: ContactFieldProps) {
  return (
    <Field label={label} error={error}>
      <Input size={size} type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" autoFocus={autoFocus} data-autofocus={autoFocus || undefined} value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

/* --------------------------------------------------------------- CodeForm */

const CODE_LENGTH = 6;
/** The one code that fails, so the error can be seen. */
const WRONG_CODE = '000000';

export interface CodeFormProps {
  /** Text of the button: "Log in". */
  action: string;
  /** "Change number" */
  backLabel: string;
  onBack: () => void;
  onDone: () => void;
  /** Checks the code for real. Throw an Error to show its message under the boxes. Leave out for the design-only demo. */
  onCheck?: (code: string) => Promise<void>;
  /** Sends a new code. Shows a "Send a new code" link with a countdown. */
  onResend?: () => Promise<void>;
  /** Seconds before a new code can be asked for. */
  resendAfter?: number;
  /** Line under the code boxes. */
  hint?: ReactNode;
  autoFocus?: boolean;
}

/** The message of an Error, or a general one. */
const errorText = (error: unknown) => (error instanceof Error && error.message) || 'Something went wrong. Try again.';

/** The 6-digit code, with checking and wrong code states. With onCheck it checks for real; without it, it is the design-only demo. */
export function CodeForm({ action, backLabel, onBack, onDone, onCheck, onResend, resendAfter = 30, hint, autoFocus = true }: CodeFormProps) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [checking, setChecking] = useState(false);
  const [wait, setWait] = useState(onResend ? resendAfter : 0);
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // Counts down to "Send a new code".
  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  const resend = () => {
    if (!onResend || wait > 0 || checking) return;
    setError(undefined);
    onResend().then(() => { setCode(''); setWait(resendAfter); }, (e: unknown) => setError(errorText(e)));
  };

  const check = (entered: string) => {
    if (checking) return;
    if (entered.length < CODE_LENGTH) return setError(`Enter all ${CODE_LENGTH} digits`);
    setError(undefined);
    setChecking(true);
    if (onCheck) {
      // Stays "checking" on success: the page moves on.
      onCheck(entered).then(onDone, (e: unknown) => {
        setChecking(false);
        setError(errorText(e));
        // Empty boxes for the next try: left full, the first new digit would send a mix of the old and the new code
        setCode('');
        form.current?.querySelector('input')?.focus();
      });
      return;
    }
    timer.current = window.setTimeout(() => {
      setChecking(false);
      if (entered === WRONG_CODE) setError('This code is not right. Check it and try again.');
      else onDone();
    }, 500);
  };

  return (
    <form ref={form} className="mn-account-form" onSubmit={(e) => { e.preventDefault(); check(code); }} noValidate>
      <Field group error={error} hint={hint ?? (onCheck ? undefined : 'Prototype: any code works, except 000000.')}>
        <OTPInput aria-label={`${CODE_LENGTH}-digit code`} length={CODE_LENGTH} autoFocus={autoFocus} value={code} onChange={(v) => { setCode(v); setError(undefined); }} onComplete={check} />
      </Field>
      <Button type="submit" variant="primary" size="lg" block loading={checking}>{action}</Button>
      <p className="mn-account-switch">
        <Button variant="link" onClick={onBack}>{backLabel}</Button>
        {onResend && <Button variant="link" disabled={wait > 0} onClick={resend}>{wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}</Button>}
      </p>
    </form>
  );
}

/** Line under the dialog title while a code is asked for. */
export const codeSentTo = (contact: Contact) => `We sent a ${CODE_LENGTH}-digit code to ${hideContact(contact)}`;

/* --------------------------------------------------------- useAccountFlow */

export interface AccountFlowOptions {
  /** Which form shows. Leave out while nothing is shown, as in a closed dialog. */
  mode?: AccountMode;
  onModeChange: (mode: AccountMode) => void;
  /** Log in gives the mobile number or the email, plus a name when it had to be asked. Sign up gives everything. */
  onDone: (user: AccountUser, mode: AccountMode) => void;
  /** True for an older account without a name. It is asked once, right after the code. */
  needsName?: (contact: Contact) => boolean;
  /** Sends the code for real. Give back where it went ("ke•••@gmail.com") to show it on the code screen. Throw an Error (with `field` if it belongs to one) to show its message. Leave out for the design-only demo. */
  sendCode?: (request: AccountRequest) => Promise<string | void>;
  /** Checks the code for real and gives back the shopper. */
  checkCode?: (request: AccountRequest, code: string) => Promise<AccountUser>;
  /** Line under the code boxes, like where to find the code while developing. */
  codeHint?: ReactNode;
}

/** What the shopper typed, handed to sendCode and checkCode. Log in: the contact. Sign up: names, phone and email. */
export interface AccountRequest {
  mode: AccountMode;
  contact: Contact;
  user: AccountUser;
}

export interface AccountFlow {
  /** "Log in", "Create your account", "Enter the code" or "What is your name?" */
  title: string;
  /** Where the code went, while it is asked for. */
  description?: string;
  /** The form of the current step. */
  body: ReactNode;
  /** Something typed would be lost by leaving now. */
  dirty: boolean;
}

type Errors = Partial<Record<'contact' | 'first' | 'last' | 'phone' | 'email', string>>;
const empty = { contact: '', first: '', last: '', phone: '', email: '' };

/** The form field an error from sendCode belongs to. */
function errorField(error: unknown, signup: boolean): keyof Errors {
  const field = (error as { field?: string } | null)?.field;
  const known: Record<string, keyof Errors> = { contact: 'contact', firstName: 'first', lastName: 'last', phone: 'phone', email: 'email' };
  return (field && known[field]) || (signup ? 'phone' : 'contact');
}

/**
 * The log in and sign up steps without a frame around them. AccountDialog puts them in a pop-up, AccountForm on a page.
 * Log in takes a mobile number or an email. Sign up asks for first and last name and both. Then a code proves it is you.
 * Design only: nothing is sent.
 */
export function useAccountFlow({ mode, onModeChange, onDone, needsName, sendCode, checkCode, codeHint }: AccountFlowOptions): AccountFlow {
  const open = Boolean(mode);
  const [wasOpen, setWasOpen] = useState(open);
  const [shown, setShown] = useState<AccountMode>(mode ?? 'login');
  const [step, setStep] = useState<'details' | 'code' | 'name'>('details');
  const [d, setD] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  // Where the API says the code went. Shown instead of what was typed (log in by number, code by email).
  const [sentTo, setSentTo] = useState<string>();
  // The shopper the server gave back after a real code check.
  const verified = useRef<AccountUser | undefined>(undefined);
  // Keeps the same words on screen while a dialog fades out. The other form starts at its first step.
  if (mode && mode !== shown) { setShown(mode); setStep('details'); setErrors({}); }
  // Starts empty every time it opens.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setStep('details'); setD(empty); setErrors({}); }
  }
  const signup = shown === 'signup';
  // "+91 98765 43210" and "98765-43210" are fine too.
  const digits = /^[+\d\s-]+$/.test(d.contact.trim()) ? phoneDigits(d.contact) : '';
  const contact: Contact = signup ? { phone: d.phone } : isPhone(digits) ? { phone: digits } : { email: d.contact.trim() };
  const names = () => ({ firstName: cleanText(d.first), lastName: cleanText(d.last) });
  const dirty = open && (step === 'name' || (signup && [d.first, d.last, d.phone, d.email].some((v) => v.trim())));

  const change = (next: Partial<typeof empty>) => {
    setD((prev) => ({ ...prev, ...next }));
    setErrors((prev) => ({ ...prev, ...Object.fromEntries(Object.keys(next).map((k) => [k, undefined])) }));
  };
  const done = (user: AccountUser) => onDone(user, shown);
  const request = (): AccountRequest => ({ mode: shown, contact, user: signup ? { ...names(), phone: d.phone, email: d.email.trim() } : contact });
  const checked = () => {
    if (verified.current) return done(verified.current);
    if (signup) return done({ ...names(), phone: d.phone, email: d.email.trim() });
    if (needsName?.(contact)) return setStep('name');
    done(contact);
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nameErrors = { first: nameError(d.first, 'first'), last: nameError(d.last, 'last') };
    const next: Errors = step === 'name' ? nameErrors
      : signup ? { ...nameErrors, phone: phoneError(d.phone), email: emailError(d.email) }
      : { contact: isPhone(digits) || isEmail(d.contact.trim()) ? undefined : 'Enter a 10-digit mobile number or an email' };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return void focusFirstError(e.currentTarget);
    if (step === 'name') return done({ ...contact, ...names() });
    if (!sendCode) return setStep('code');
    if (sending) return;
    const form = e.currentTarget;
    setSending(true);
    sendCode(request())
      .then((where) => { setSentTo(where || undefined); setStep('code'); }, (error: unknown) => {
        setErrors({ [errorField(error, signup)]: errorText(error) });
        focusFirstError(form);
      })
      .finally(() => setSending(false));
  };
  const nameFields = <NameFields first={d.first} last={d.last} errors={errors} onChange={change} autoFocus />;

  const body = step === 'code' ? (
    <CodeForm
      action={signup ? 'Create account' : 'Log in'}
      backLabel={contact.phone ? 'Change number' : 'Change email'}
      onBack={() => setStep('details')}
      onDone={checked}
      onCheck={checkCode && (async (code) => { verified.current = await checkCode(request(), code); })}
      onResend={sendCode && (async () => { setSentTo((await sendCode(request())) || undefined); })}
      hint={codeHint}
    />
  ) : (
    <form key={`${shown}-${step}`} className="mn-account-form" onSubmit={submit} noValidate>
      {step === 'name' ? nameFields : signup ? (
        <>
          {nameFields}
          <PhoneField value={d.phone} error={errors.phone} onChange={(phone) => change({ phone })} />
          <EmailField value={d.email} error={errors.email} onChange={(email) => change({ email })} />
        </>
      ) : (
        <Field label="Mobile number or email" error={errors.contact}>
          <Input size="lg" autoFocus data-autofocus autoComplete="username" autoCapitalize="none" spellCheck={false} value={d.contact} onChange={(e) => change({ contact: e.target.value })} />
        </Field>
      )}
      <Button type="submit" variant="primary" size="lg" block loading={sending}>Continue</Button>
      {step === 'details' && (
        <p className="mn-account-switch">
          {signup ? 'Already have an account?' : 'New to ZapKart?'}
          <Button variant="link" onClick={() => { setErrors({}); onModeChange(signup ? 'login' : 'signup'); }}>{signup ? 'Log in' : 'Sign up'}</Button>
        </p>
      )}
    </form>
  );

  return {
    title: step === 'code' ? 'Enter the code' : step === 'name' ? 'What is your name?' : signup ? 'Create your account' : 'Log in',
    description: step === 'code' ? (sentTo ? `We sent a 6-digit code to ${sentTo}` : codeSentTo(contact)) : undefined,
    body,
    dirty,
  };
}

/* ---------------------------------------------------------- AccountDialog */

export interface AccountDialogProps extends Omit<AccountFlowOptions, 'onDone'> {
  onClose: () => void;
  /** Log in gives the mobile number or the email, plus a name when it had to be asked. Sign up gives everything. */
  onDone: (user: AccountUser, mode: AccountMode) => void;
}

/** Log in and sign up in a pop-up. Closing it with something typed asks first. */
export function AccountDialog({ mode, onClose, onDone, ...rest }: AccountDialogProps) {
  const flow = useAccountFlow({ ...rest, mode, onDone: (user, how) => { onDone(user, how); onClose(); } });
  const { tryClose, confirm } = useDiscard(flow.dirty, onClose);
  return (
    <>
      <Modal open={Boolean(mode)} onClose={tryClose} size="sm" title={flow.title} description={flow.description}>{flow.body}</Modal>
      {confirm}
    </>
  );
}

/* ------------------------------------------------------------ AccountForm */

export interface AccountFormProps extends Omit<AccountFlowOptions, 'mode'>, Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  mode: AccountMode;
}

/** Log in and sign up on a page of their own, under the page heading. The same steps as AccountDialog. */
export function AccountForm({ mode, onModeChange, onDone, needsName, sendCode, checkCode, codeHint, className, ...rest }: AccountFormProps) {
  const { title, description, body } = useAccountFlow({ mode, onModeChange, onDone, needsName, sendCode, checkCode, codeHint });
  return (
    <div className={cx('mn-account-panel', className)} {...rest}>
      <div className="mn-account-panel-head">
        <h1 className="mn-h2">{title}</h1>
        {description && <p className="u-muted">{description}</p>}
      </div>
      {body}
    </div>
  );
}
