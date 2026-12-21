import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const optionalString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : undefined));

const isVercelRuntime = Boolean(process.env.VERCEL);
const isVercelProduction = process.env.VERCEL_ENV === 'production';

const envSchema = z.object({
  // Na Vercel o NODE_ENV não é definido automaticamente em runtime; usamos o
  // VERCEL_ENV para reconhecer produção (cookie Secure/SameSite=None etc.).
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default(isVercelProduction || process.env.NODE_ENV === 'production' ? 'production' : 'development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3333),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  PUBLIC_API_URL: z.string().default('http://localhost:3333'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  DB_SSL: z.enum(['require', 'verify-full', 'disable']).default('require'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET precisa de ao menos 32 caracteres'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET precisa de ao menos 32 caracteres'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  COOKIE_DOMAIN: optionalString,

  WEBHOOK_VERIFY_TOKEN: z.string().min(8, 'WEBHOOK_VERIFY_TOKEN precisa de ao menos 8 caracteres'),
  META_APP_SECRET: optionalString,
  META_ACCESS_TOKEN: optionalString,
  META_GRAPH_API_VERSION: z.string().default('v23.0'),

  WHATSAPP_GATEWAY_URL: optionalString,
  WHATSAPP_GATEWAY_API_KEY: optionalString,

  AI_API_KEY: optionalString,
  AI_BASE_URL: z.string().default('https://api.openai.com/v1'),
  AI_MODEL: z.string().default('gpt-4.1-mini'),
  UPLOAD_DIR: z.string().default('uploads'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `  • ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error(`\n[orbe] Configuração de ambiente inválida:\n${issues}\n`);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;

// Origem do frontend publicado na Vercel. Mantida como fallback de produção
// para o login funcionar mesmo se a variável CORS_ORIGIN estiver ausente ou
// desatualizada no painel da Vercel.
const PRODUCTION_FRONTEND_ORIGINS = ['https://orbe-crm-chi.vercel.app'];

const configuredCorsOrigins = env.CORS_ORIGIN.split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const corsOrigins = Array.from(
  new Set([
    ...configuredCorsOrigins,
    ...(env.NODE_ENV === 'production' && isVercelRuntime ? PRODUCTION_FRONTEND_ORIGINS : []),
  ]),
);
