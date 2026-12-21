import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { env } from '../../config/env';
import { logger } from '../logging/logger';

/**
 * O driver `pg` passou a interpretar `sslmode=require` como `verify-full`.
 * Para provedores gerenciados (Aiven, Neon, RDS) com CA própria, removemos o
 * parâmetro da URL e controlamos o SSL explicitamente via DB_SSL.
 */
function buildConnectionConfig(): { connectionString: string; ssl: false | { rejectUnauthorized: boolean } } {
  const url = new URL(env.DATABASE_URL);
  const urlSslMode = url.searchParams.get('sslmode');
  url.searchParams.delete('sslmode');
  url.searchParams.delete('ssl');

  const sslMode = env.DB_SSL ?? urlSslMode ?? 'require';
  if (sslMode === 'disable') {
    return { connectionString: url.toString(), ssl: false };
  }

  return {
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: sslMode === 'verify-full' },
  };
}

const connection = buildConnectionConfig();

export const pool = new Pool({
  ...connection,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 12_000,
  application_name: 'orbe-crm-api',
});

pool.on('error', (error) => {
  logger.error('Erro inesperado no pool PostgreSQL', { error });
});

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<QueryResult<T>> {
  const startedAt = Date.now();
  const result = await pool.query<T>(text, params);
  const duration = Date.now() - startedAt;
  if (duration > 800) {
    logger.warn('Query lenta detectada', { durationMs: duration, rows: result.rowCount });
  }
  return result;
}

export async function withTransaction<T>(handler: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await handler(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
