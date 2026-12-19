import { z } from 'zod';

// The shape every .env file must have. The app refuses to start if it doesn't match.
export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8080),
  MYSQL_URL: z.string().startsWith('mysql://'),
  MONGO_URI: z.string().startsWith('mongodb'),
  CLIENT_URLS: z
    .string()
    .default('http://localhost:5173,http://localhost:5174')
    .transform((list) => list.split(',').map((url) => url.trim())),
});

export type Env = z.infer<typeof envSchema>;

// NestJS calls this once at start-up with everything from .env.
export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid .env settings:\n${problems}`);
  }
  return result.data;
}