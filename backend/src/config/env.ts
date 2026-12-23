import { z } from 'zod';

// The shape every .env file must have. The app refuses to start if it doesn't match.
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  // Signs login tokens. At least 32 characters so it can't be guessed.
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters (use: openssl rand -hex 32)'),
  MYSQL_URL: z.string().startsWith('mysql://'),
  // Path to the certificate file that proves the database is the real one (needed for AWS RDS). See mysql-tls.ts.
  MYSQL_CA: z.string().optional(),
  MONGO_URI: z.string().startsWith('mongodb'),
  CLIENT_URLS: z
    .string()
    .default('http://localhost:5173,http://localhost:5174')
    .transform((list) => list.split(',').map((url) => url.trim())),
  // The admin dashboard's address. Invite and password-reset emails link here.
  ADMIN_URL: z.url().default('http://localhost:5174'),
  // This API's own address, as browsers reach it. Uploaded photos get addresses that start with it.
  PUBLIC_API_URL: z.url().default('http://localhost:8080').transform((url) => url.replace(/\/+$/, '')),
  // Where uploaded photos are kept on this computer (relative to the backend folder), when S3_BUCKET is not set.
  UPLOADS_DIR: z.string().min(1).default('uploads'),
  // A private S3 bucket for the photos. Set it on AWS. Leave it out and photos stay on the disk.
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default('ap-south-1'), // Mumbai
  // Only for another service that speaks the S3 language. Leave it out on AWS.
  S3_ENDPOINT: z.url().optional(),
  // The keys of that other service. Not needed on AWS: the server's role is used there.
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  // How many web servers stand in front of the API (Caddy on AWS = 1, Vercel = 1). With 0, everyone behind it would look like
  // one visitor to the rate limits. Never higher than the truth: visitors could then pretend to be someone else.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  // The Swagger page at /api/docs. Leave it out: on while developing, off in production.
  API_DOCS: z.enum(['on', 'off']).optional(),
  // Razorpay TEST keys (dashboard → Test mode → API keys). Live keys are refused while ZapKart is a learning project.
  // Leave them out and online payment is turned off: only cash on delivery works.
  RAZORPAY_KEY_ID: z.string().regex(/^rzp_test_\w+$/, 'must be a Razorpay TEST key id (starts with rzp_test_)').optional(),
  RAZORPAY_KEY_SECRET: z.string().min(10).optional(),
  // Google key for the address map (Places and Geocoding only). Leave it out and shoppers type their address.
  GOOGLE_MAPS_API_KEY: z.string().min(20).optional(),
  // gmail = really send emails. log = only print them in the terminal (for tests, so no real mail goes out).
  MAIL_DELIVERY: z.enum(['gmail', 'log']).default('gmail'),
  // The Gmail account that sends the login codes.
  GMAIL_USER: z.email('must be a Gmail address, like zapkart.mail@gmail.com'),
  // Locks (encrypts) store owners' bank account numbers. 32 random bytes, written as base64 (44 characters).
  // Make one with: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
  // Keep it safe: without this exact key, saved account numbers can't be read again.
  DATA_KEY: z
    .string()
    .refine((value) => /^[A-Za-z0-9+/]{43}=$/.test(value) && Buffer.from(value, 'base64').length === 32, 'must be 32 random bytes in base64 (44 characters, ending in =)'),
  // Google shows the App password as "abcd efgh ijkl mnop". The spaces are removed here.
  GMAIL_APP_PASSWORD: z
    .string()
    .transform((value) => value.replace(/\s/g, ''))
    .pipe(z.string().length(16, 'must be the 16-letter App password from Google, not your Gmail password')),
});

export type Env = z.infer<typeof envSchema>;

// NestJS calls this once at start-up with everything from .env.
export function validateEnv(config: Record<string, unknown>): Env {
  // "S3_BUCKET=" with nothing after it means "not set", the same as leaving the line out.
  const filled = Object.fromEntries(Object.entries(config).filter(([, value]) => value !== ''));
  const result = envSchema.safeParse(filled);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid .env settings:\n${problems}`);
  }
  return result.data;
}