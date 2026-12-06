import { Pool } from 'pg';
import type { UploadStorage } from './storage-types';

const TABLE = 'app_uploaded_files';

declare global {
  // Kept on globalThis so "next dev" hot reloads reuse one pool.
  var __appUploadsPool: Pool | undefined;
  var __appUploadsTableReady: Promise<unknown> | undefined;
}

const getPool = (connectionString: string) => {
  globalThis.__appUploadsPool ??= new Pool({
    connectionString,
    max: 3,
    idleTimeoutMillis: 10_000,
  });
  return globalThis.__appUploadsPool;
};

const ensureTable = (pool: Pool) => {
  globalThis.__appUploadsTableReady ??= pool
    .query(
      `CREATE TABLE IF NOT EXISTS ${TABLE} (
        key text PRIMARY KEY,
        content_type text NOT NULL,
        data bytea NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`
    )
    .catch((error: unknown) => {
      // Let the next upload retry instead of caching the failure.
      globalThis.__appUploadsTableReady = undefined;
      throw error;
    });
  return globalThis.__appUploadsTableReady;
};

/**
 * Keeps uploads in the app's own Postgres database (table
 * `app_uploaded_files`), so uploads work with no storage service at all.
 * Good for small apps; connect S3-compatible storage for heavy use, since
 * every file is read through the database.
 */
export const createDatabaseStorage = (
  connectionString: string
): UploadStorage => {
  const pool = getPool(connectionString);
  return {
    name: 'database',
    skipOnError: false,
    put: async ({ key, bytes, contentType }) => {
      await ensureTable(pool);
      await pool.query(
        `INSERT INTO ${TABLE} (key, content_type, data) VALUES ($1, $2, $3)`,
        [key, contentType, bytes]
      );
    },
    get: async (key) => {
      await ensureTable(pool);
      const { rows } = await pool.query<{
        content_type: string;
        data: Buffer;
      }>(`SELECT content_type, data FROM ${TABLE} WHERE key = $1`, [key]);
      const [row] = rows;
      return row
        ? { body: new Uint8Array(row.data), contentType: row.content_type }
        : null;
    },
    publicUrl: () => null,
    remove: async (key) => {
      try {
        await pool.query(`DELETE FROM ${TABLE} WHERE key = $1`, [key]);
      } catch (error) {
        // No uploads table = nothing was ever stored here.
        if ((error as { code?: string }).code === '42P01') return;
        throw error;
      }
    },
  };
};
