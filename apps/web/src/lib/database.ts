import { Pool as NeonPool, neonConfig } from '@neondatabase/serverless';
import { Pool as PgPool } from 'pg';
import ws from 'ws';

/**
 * Hosts served through Neon's proxy, which the Neon serverless driver needs.
 * Every other Postgres (a managed host, a local server, ...)
 * is reached over plain TCP with node-postgres. Don't remove this switch: the
 * Neon driver cannot connect to a regular Postgres server.
 */
const NEON_HOST_SUFFIXES = ['.neon.tech', '.postgres.vercel-storage.com'];

export function isNeonDatabaseUrl(connectionString: string | undefined) {
  if (!connectionString) {
    return false;
  }
  try {
    const { hostname } = new URL(connectionString);
    return NEON_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix));
  } catch (_error) {
    return false;
  }
}

const POOL_OPTIONS = {
  max: 10,
  // Close idle connections before the server does: some hosted databases
  // sleep when unused and drop their connections.
  idleTimeoutMillis: 10_000,
  // Leave time for a sleeping database to wake up.
  connectionTimeoutMillis: 15_000,
};

/**
 * Without a listener, an idle connection the server closes crashes the whole
 * process. The pool replaces the connection on the next query.
 */
function logPoolError(error: Error) {
  console.error('Database connection lost; it will reconnect on the next query:', error);
}

/**
 * SSL follows the connection URL. For remote databases, use sslmode=verify-full
 * and sslrootcert if the host requires its own CA bundle (see MIGRATION.md).
 * pg also verifies certificates with sslmode=require. Local databases may omit SSL.
 */
export function createDatabasePool(connectionString: string | undefined) {
  if (isNeonDatabaseUrl(connectionString)) {
    neonConfig.webSocketConstructor = ws;
    const neonPool = new NeonPool({ connectionString, ...POOL_OPTIONS });
    neonPool.on('error', logPoolError);
    return neonPool;
  }
  const pgPool = new PgPool({ connectionString, ...POOL_OPTIONS });
  pgPool.on('error', logPoolError);
  return pgPool;
}

declare global {
  // Kept on globalThis so "next dev" hot reloads reuse one pool instead of
  // opening a new one per reload.
  var __appDatabasePool: NeonPool | PgPool | undefined;
}

/** The app-wide pool for DATABASE_URL, shared by sign-in and the sql helper. */
export function getDatabasePool() {
  globalThis.__appDatabasePool ??= createDatabasePool(process.env.DATABASE_URL);
  return globalThis.__appDatabasePool;
}

/** The shared pool when DATABASE_URL is a regular (non-Neon) Postgres. */
export function getPgPool() {
  const pool = getDatabasePool();
  return pool instanceof PgPool ? pool : null;
}
