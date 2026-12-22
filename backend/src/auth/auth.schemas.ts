import { z } from 'zod';

// The same rules the website checks, checked again here: never trust the browser.
export const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number');
export const email = z.string().trim().toLowerCase().max(190, 'This email is too long').pipe(z.email('Enter a valid email'));
export const name = (which: 'first' | 'last') =>
  z.string().trim().min(1, `Enter your ${which} name`).max(60, `Your ${which} name is too long`);
export const code = z.string().regex(/^\d{6}$/, 'Enter all 6 digits');

// Log in: a mobile number OR an email, not both.
const loginShape = { mode: z.literal('login'), phone: phone.optional(), email: email.optional() };
const oneContact = (d: { phone?: string; email?: string }) => Boolean(d.phone) !== Boolean(d.email);
const oneContactRule = { message: 'Enter a 10-digit mobile number or an email', path: ['contact'] };

// Sign up: everything. The code goes to the email.
const signupShape = { mode: z.literal('signup'), firstName: name('first'), lastName: name('last'), phone, email };

/** POST /auth/otp/request */
export const requestCodeSchema = z.discriminatedUnion('mode', [
  z.object(loginShape).refine(oneContact, oneContactRule),
  z.object(signupShape),
]);

/** POST /auth/otp/verify: the same details again, plus the code. */
export const verifyCodeSchema = z.discriminatedUnion('mode', [
  z.object({ ...loginShape, code }).refine(oneContact, oneContactRule),
  z.object({ ...signupShape, code }),
]);

export type RequestCodeBody = z.infer<typeof requestCodeSchema>;
export type VerifyCodeBody = z.infer<typeof verifyCodeSchema>;

/* ---------- Answers (used by the Swagger docs) ---------- */

export const codeSentSchema = z.object({
  sentTo: z.string().meta({ description: 'The email the code went to, partly hidden.', example: 'ke•••@gmail.com' }),
  expiresIn: z.number().meta({ description: 'Seconds the code works for.', example: 600 }),
  resendIn: z.number().meta({ description: 'Seconds before a new code can be asked for.', example: 30 }),
});

export const publicCustomerSchema = z.object({
  id: z.number().meta({ example: 4 }),
  firstName: z.string().meta({ example: 'Keshav' }),
  lastName: z.string().meta({ example: 'Divate' }),
  phone: z.string().meta({ example: '9876543210' }),
  email: z.string().meta({ example: 'keshav@example.com' }),
  wantsOffers: z.boolean(),
});

export const sessionSchema = z.object({
  accessToken: z.string().meta({ description: 'Send as "Authorization: Bearer <accessToken>". Works for 15 minutes.' }),
  customer: publicCustomerSchema,
});

export const meSchema = z.object({ customer: publicCustomerSchema });
