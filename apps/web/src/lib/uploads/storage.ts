import { randomUUID } from 'node:crypto';
import { createDatabaseStorage } from './database-storage';
import { createReplitStorage, isRunningOnReplit } from './replit-storage';
import { createS3Storage, readS3Config } from './s3-storage';
import type { UploadStorage } from './storage-types';

type Env = Readonly<Record<string, string | undefined>>;

/** Largest file the upload route and helper accept. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Path the app serves stored files from (see app/api/upload/[key]/route.ts). */
export const UPLOADS_ROUTE = '/api/upload';

const KEY_PATTERN = /^[0-9a-f-]{36}(?:\.[a-z0-9]{1,10})?$/;

export const isUploadKey = (key: string) => KEY_PATTERN.test(key);

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/heic': 'heic',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/json': 'json',
};

export const createUploadKey = (contentType: string) => {
  const extension = EXTENSIONS[contentType];
  return extension ? `${randomUUID()}.${extension}` : randomUUID();
};

/**
 * Where uploads live, in order: S3-compatible storage when S3_BUCKET is set,
 * otherwise Replit App Storage when the app runs on Replit, then the app's
 * own database. New files go to the first store that accepts them; files are
 * read from each in turn, so earlier uploads keep working after a switch.
 */
export const getUploadStorages = (env: Env): UploadStorage[] => {
  const s3 = readS3Config(env);
  const databaseUrl = env.DATABASE_URL;
  return [
    ...(s3 ? [createS3Storage(s3)] : []),
    ...(!s3 && isRunningOnReplit(env) ? [createReplitStorage()] : []),
    ...(databaseUrl ? [createDatabaseStorage(databaseUrl)] : []),
  ];
};

/**
 * The URL to hand back for a stored file: the store's own public URL when it
 * has one, otherwise this app's route, made absolute with APP_URL so it also
 * works from the mobile app and in emails.
 */
export const getUploadUrl = ({
  storage,
  key,
  env,
}: {
  storage: UploadStorage;
  key: string;
  env: Env;
}) => {
  const direct = storage.publicUrl(key);
  if (direct) {
    return direct;
  }
  const appUrl = env.APP_URL?.replace(/\/+$/, '') ?? '';
  return `${appUrl}${UPLOADS_ROUTE}/${key}`;
};
