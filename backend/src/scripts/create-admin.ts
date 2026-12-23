// Makes the first super admin, who can then invite everyone else from the admin panel.
// Run in the backend folder:  npm run admin:create -- --name "Your Name" --email you@example.com
// It prints a link to set the password (no password is ever typed in the terminal).
import { createHash, randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import knex from 'knex';
import { mysqlTls } from '../database/mysql-tls.ts'; // .ts: Node runs this file directly

process.loadEnvFile(process.env.ENV_FILE || '.env'); // ENV_FILE=.env.vercel works on the online copy
const { values } = parseArgs({ options: { name: { type: 'string' }, email: { type: 'string' } } });
const name = values.name?.trim();
const email = values.email?.trim().toLowerCase();
const usage = 'Usage: npm run admin:create -- --name "Your Name" --email you@example.com';
if (!name || !email) {
  console.error(`Both --name and --email are needed.\n${usage}`);
  process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error(`"${email}" is not a valid email address (check for a double @ or a missing dot). Nothing was created.\n${usage}`);
  process.exit(1);
}

const db = knex({
  client: 'mysql2',
  connection: { uri: process.env.MYSQL_URL, ssl: mysqlTls(process.env), timezone: 'Z' },
});

try {
  const role = await db('roles').where({ slug: 'super-admin' }).first('id');
  if (!role) throw new Error('No super-admin role yet. Run "npm run db:seed" first.');
  if (await db('staff').where({ email }).first('id')) throw new Error(`${email} already has an account. Use "Forgot password" on the login page.`);

  const token = randomBytes(32).toString('base64url');
  await db('staff').insert({
    name,
    email,
    role_id: role.id,
    status: 'invited',
    invite_token_hash: createHash('sha256').update(token).digest('hex'),
    invite_expires_at: new Date(Date.now() + 7 * 86_400_000),
  });
  const adminUrl = process.env.ADMIN_URL ?? 'http://localhost:5174';
  console.log(`Super admin ${name} <${email}> created.`);
  console.log(`Open this link within 7 days to set the password:\n${adminUrl}/set-password?token=${token}`);
  console.log(`(Or in Swagger: POST /api/v1/admin/auth/accept-invite with { "token": "${token}", "password": "..." })`);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
