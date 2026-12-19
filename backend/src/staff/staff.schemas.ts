import { z } from 'zod';
import { permissionIds } from '../access/permissions.js';

/* ---------- Pieces ---------- */

const email = z.string().trim().toLowerCase().max(190, 'This email is too long').pipe(z.email('Enter a valid email'));
const name = z.string().trim().min(2, 'Enter the full name').max(100, 'This name is too long');
const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number');
/** Long beats complicated: 10+ characters, any kind. */
export const newPassword = z.string().min(10, 'Use at least 10 characters').max(128, 'Use at most 128 characters');
const linkToken = z.string().min(20).max(100);
const id = z.number().int().positive();

/* ---------- Requests: staff login ---------- */

export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(128) });
export const forgotPasswordSchema = z.object({ email });
export const setPasswordSchema = z.object({
  token: linkToken.meta({ description: 'The token from the email link (?token=...)' }),
  password: newPassword,
});
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword });
export const updateProfileSchema = z
  .object({ name, phone: phone.nullable(), onShift: z.boolean() })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' });

/* ---------- Requests: managing staff ---------- */

export const inviteStaffSchema = z.object({
  name,
  email,
  phone: phone.optional(),
  roleId: id,
  storeIds: z.array(id).max(50).default([]).meta({ description: 'Required for store roles, empty for roles that see every store.' }),
});

export const updateStaffSchema = z
  .object({
    name,
    phone: phone.nullable(),
    roleId: id,
    storeIds: z.array(id).max(50),
    status: z.enum(['active', 'off']).meta({ description: '"off" ends their access at once (every login on every device).' }),
    onShift: z.boolean(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' });

export const listStaffQuery = z.object({
  q: z.string().trim().max(100).optional().describe('Part of a name or email'),
  roleId: z.coerce.number().int().positive().optional(),
  status: z.enum(['invited', 'active', 'off']).optional(),
  storeId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

/* ---------- Requests: roles ---------- */

export const roleInputSchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(255).optional(),
  scope: z.enum(['all', 'store']).meta({ description: '"store": people with this role only see the stores they are given.' }),
  home: z.enum(['network', 'store', 'packing', 'stock', 'catalog', 'support']),
  permissions: z.array(z.enum(permissionIds)).max(permissionIds.length).meta({ description: 'Permissions they need are added by themselves.' }),
});
export const roleUpdateSchema = roleInputSchema.partial().refine((body) => Object.keys(body).length > 0, { message: 'Change at least one field' });

/* ---------- Answers ---------- */

const storeRef = z.object({ id: z.number(), slug: z.string(), name: z.string().meta({ example: 'Indiranagar' }) });
const roleRef = z.object({
  id: z.number(),
  slug: z.string().meta({ example: 'store-manager' }),
  name: z.string().meta({ example: 'Store manager' }),
  scope: z.enum(['all', 'store']),
  home: z.enum(['network', 'store', 'packing', 'stock', 'catalog', 'support']),
});

export const staffViewSchema = z.object({
  id: z.number(),
  name: z.string().meta({ example: 'Priya Nair' }),
  email: z.string().meta({ example: 'priya@zapkart.example' }),
  phone: z.string().nullable(),
  photoUrl: z.string().nullable(),
  status: z.enum(['invited', 'active', 'off']),
  onShift: z.boolean(),
  lastSeenAt: z.string().nullable(),
  partnerId: z.number().nullable().meta({ description: 'Store owners only: their business.' }),
  role: roleRef,
  stores: z.array(storeRef),
});

export const staffListSchema = z.object({
  items: z.array(staffViewSchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});

export const invitedSchema = z.object({
  staff: staffViewSchema,
  inviteSent: z.boolean().meta({ description: 'false when the email could not be sent; use "Resend invite" later.' }),
});

export const meSchema = z.object({
  staff: staffViewSchema,
  permissions: z.array(z.enum(permissionIds)),
});

export const staffSessionSchema = z.object({
  accessToken: z.string().meta({ description: 'Send as "Authorization: Bearer <accessToken>". Works for 15 minutes.' }),
  me: meSchema,
});

export const roleViewSchema = roleRef.extend({
  description: z.string().nullable(),
  builtIn: z.boolean(),
  locked: z.boolean(),
  permissions: z.array(z.enum(permissionIds)),
  staffCount: z.number(),
});

export const permissionListSchema = z.array(
  z.object({ id: z.enum(permissionIds), needs: z.enum(permissionIds).nullable() }),
);

export type InviteStaffBody = z.infer<typeof inviteStaffSchema>;
export type UpdateStaffBody = z.infer<typeof updateStaffSchema>;
export type ListStaffQuery = z.infer<typeof listStaffQuery>;
export type RoleInput = z.infer<typeof roleInputSchema>;
export type RoleUpdate = z.infer<typeof roleUpdateSchema>;
export type StaffView = z.infer<typeof staffViewSchema>;
export type RoleView = z.infer<typeof roleViewSchema>;
export type UpdateProfileBody = z.infer<typeof updateProfileSchema>;
