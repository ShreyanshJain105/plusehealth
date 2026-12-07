import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/pulsehealth'),
  REDIS_URL: z.string().optional().default(''),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('pulsehealth_dev_access_secret_min_32_characters_long_2026'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('pulsehealth_dev_refresh_secret_min_32_characters_long_2026'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? process.env.NODE_ENV === 'production' : v === 'true')),
  COOKIE_SAME_SITE: z
    .enum(['lax', 'strict', 'none'])
    .optional(),
  SERVE_CLIENT: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  AUTO_SEED_ON_EMPTY: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SLOT_HOLD_TTL_MINUTES: z.coerce.number().int().min(1).max(30).default(5),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('[ENV] Invalid configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export function parseDurationToMs(expr: string, fallbackMs: number): number {
  const match = /^(\d+)([smhd])$/i.exec(expr.trim());
  if (!match) return fallbackMs;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * (multipliers[unit] ?? 1000);
}
