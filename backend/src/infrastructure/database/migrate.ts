import fs from 'node:fs/promises';
import path from 'node:path';
import { pool, closePool } from './postgres.pool';
import { logger } from '../logging/logger';

async function ensureMigrationsTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

export async function runMigrations(): Promise<void> {
  await ensureMigrationsTable();
  const migrationsDir = path.resolve(__dirname, 'migrations');
  const files = (await fs.readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();

  for (const file of files) {
    const alreadyApplied = await pool.query('SELECT 1 FROM schema_migrations WHERE id = $1', [file]);
    if (alreadyApplied.rowCount && alreadyApplied.rowCount > 0) {
      logger.info('Migration já aplicada', { migration: file });
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [file]);
      await client.query('COMMIT');
      logger.info('Migration aplicada', { migration: file });
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Falha ao aplicar migration', { migration: file, error });
      throw error;
    } finally {
      client.release();
    }
  }
}

if (require.main === module) {
  runMigrations()
    .then(async () => {
      logger.info('Banco de dados atualizado com sucesso.');
      await closePool();
    })
    .catch(async (error) => {
      logger.error('Migração abortada.', { error });
      await closePool();
      process.exit(1);
    });
}
