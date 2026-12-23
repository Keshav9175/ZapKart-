/** Checks for names, mobile numbers and emails. One place for sign up, profile and addresses. */

export interface AccountUser {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  /** Address of their profile photo. */
  photo?: string;
}
export type Contact = Pick<AccountUser, 'phone' | 'email'>;

/** No spaces around it, and never two in a row. */
export const cleanText = (text: string) => text.trim().replace(/\s+/g, ' ');

export const fullName = (u: AccountUser) => cleanText(`${u.firstName ?? ''} ${u.lastName ?? ''}`);
export const showPhone = (phone: string) => `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;

/** Letters from any language, with spaces, hyphens, apostrophes and dots. */
const NAME = /^(?:[\p{L}\p{M} .'’-]|\u200c|\u200d)+$/u;
export function nameError(text: string, which: 'first' | 'last'): string | undefined {
  const name = cleanText(text);
  if (!name) return `Enter your ${which} name`;
  if (/\p{N}/u.test(name)) return 'A name can’t have numbers';
  return NAME.test(name) && /\p{L}/u.test(name) ? undefined : 'Use letters only';
}

/** Only the 10 digits, also from "+91 98765-43210" or "098765 43210". */
export const phoneDigits = (text: string) => {
  const digits = text.replace(/\D/g, '');
  return (digits.length > 10 ? digits.replace(/^(91|0)/, '') : digits).slice(0, 10);
};
export const isPhone = (text: string) => /^[6-9]\d{9}$/.test(text);
export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text);
export const phoneError = (text: string) => (!text ? 'Enter your mobile number' : isPhone(text) ? undefined : 'Enter a 10-digit mobile number');
export const emailError = (text: string) => (!text.trim() ? 'Enter your email' : isEmail(text.trim()) ? undefined : 'Enter an email like name@example.com');

/** "+91 ••••• •3875": enough to recognise, not enough to copy. */
export const hidePhone = (v: string) => `+91 ••••• •${v.slice(-4)}`;
/** "le•••@mail.com" */
export const hideEmail = (v: string) => v.replace(/^(.{1,2})[^@]*/, '$1•••');
export const hideContact = ({ phone, email }: Contact) => (phone ? hidePhone(phone) : hideEmail(email ?? ''));
