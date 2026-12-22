import { z } from 'zod';
import { code, email, name, phone } from '../auth/auth.schemas.js';

/** PATCH /me/profile: only what changes. */
export const profileInputSchema = z.object({
  firstName: name('first').optional().meta({ example: 'Asha' }),
  lastName: name('last').optional().meta({ example: 'Verma' }),
  wantsOffers: z.boolean().optional().meta({ description: 'Offer messages. Order updates always go out.' }),
}).refine((d) => Object.values(d).some((v) => v !== undefined), 'Nothing to change');
export type ProfileInput = z.infer<typeof profileInputSchema>;

const oneOf = (d: { phone?: string; email?: string }) => Boolean(d.phone) !== Boolean(d.email);
const oneOfRule = { message: 'Send a new mobile number or a new email, not both', path: ['contact'] };
const contactShape = {
  phone: phone.optional().meta({ description: 'The new mobile number. Leave out when changing the email.', example: '9876543210' }),
  email: email.optional().meta({ description: 'The new email. Leave out when changing the number.' }),
};

/** POST /me/profile/contact/code */
export const contactSchema = z.object(contactShape).refine(oneOf, oneOfRule);
export type ContactInput = z.infer<typeof contactSchema>;

/** PUT /me/profile/contact: the same again, plus the code. */
export const contactCodeSchema = z.object({ ...contactShape, code }).refine(oneOf, oneOfRule);
export type ContactCodeInput = z.infer<typeof contactCodeSchema>;
