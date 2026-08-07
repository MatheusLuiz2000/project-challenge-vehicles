import 'dotenv/config';
import { z } from 'zod';

const booleanFromEnv = z.enum(['true', 'false', '1', '0']).transform((value) => value === 'true' || value === '1');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().max(65535).default(3005),

  DATABASE_URL: z.string().min(1).default('postgresql://vpic:vpic@localhost:5435/vpic?schema=public'),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  LOG_PRETTY: booleanFromEnv.default('false'),

  VPIC_BASE_URL: z.string().url().default('https://vpic.nhtsa.dot.gov/api/vehicles'),
  VPIC_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  VPIC_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(3),
  VPIC_RETRY_BASE_DELAY_MS: z.coerce.number().int().min(0).default(300),

  INGEST_CONCURRENCY: z.coerce.number().int().positive().max(50).default(10),

  INGEST_MAKE_LIMIT: z.coerce.number().int().min(0).default(100),
  INGEST_BATCH_SIZE: z.coerce.number().int().positive().default(200),

  INGEST_ON_STARTUP: booleanFromEnv.default('false'),
  GRAPHIQL_ENABLED: booleanFromEnv.default('false'),

  GRAPHQL_MAX_DEPTH: z.coerce.number().int().positive().max(50).default(8),
  GRAPHQL_INTROSPECTION_ENABLED: booleanFromEnv.optional(),

  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
});

export type AppConfig = Omit<z.infer<typeof envSchema>, 'GRAPHQL_INTROSPECTION_ENABLED'> & {
  isProduction: boolean;
  isTest: boolean;
  GRAPHQL_INTROSPECTION_ENABLED: boolean;
};

let cached: AppConfig | null = null;

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cached) return cached;

  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${issues}`);
  }

  const isProduction = parsed.data.NODE_ENV === 'production';

  cached = {
    ...parsed.data,
    isProduction,
    isTest: parsed.data.NODE_ENV === 'test',
    GRAPHQL_INTROSPECTION_ENABLED: parsed.data.GRAPHQL_INTROSPECTION_ENABLED ?? !isProduction,
  };

  return cached;
}

export function resetConfig(): void {
  cached = null;
}

export const config = loadConfig();
