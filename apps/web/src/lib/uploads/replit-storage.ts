import type { UploadStorage } from './storage-types';

const CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  heic: 'image/heic',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  txt: 'text/plain',
  csv: 'text/csv',
  json: 'application/json',
};

/** App Storage keeps no content type, so it comes from the key's extension. */
const contentTypeForKey = (key: string) =>
  CONTENT_TYPES[key.split('.').at(1) ?? ''] ?? 'application/octet-stream';

/**
 * Replit sets REPLIT_DEPLOYMENT=1 in published apps and REPL_ID in every
 * Replit App (https://docs.replit.com/core-concepts/project-editor/app-setup/secrets,
 * https://docs.replit.com/features/project-setup/configuration).
 */
export const isRunningOnReplit = (
  env: Readonly<Record<string, string | undefined>>
) => env.REPLIT_DEPLOYMENT === '1' || Boolean(env.REPL_ID);

type RequestResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

type ReplitClient = {
  uploadFromBytes: (
    name: string,
    contents: Buffer
  ) => Promise<RequestResult<null>>;
  exists: (name: string) => Promise<RequestResult<boolean>>;
  downloadAsBytes: (name: string) => Promise<RequestResult<Buffer | [Buffer]>>;
};

declare global {
  var __appReplitStorageClient: Promise<ReplitClient> | undefined;
}

/**
 * The documented client (https://docs.replit.com/features/sdks/object-storage-javascript-sdk)
 * uses the bucket created in the App Storage tool. Loaded lazily so other
 * hosts never touch it.
 */
const getClient = () => {
  globalThis.__appReplitStorageClient ??= import('@replit/object-storage').then(
    ({ Client }) => new Client()
  );
  return globalThis.__appReplitStorageClient;
};

const describeError = (error: unknown) =>
  error instanceof Error ? error.message : JSON.stringify(error);

/**
 * Replit App Storage, used automatically when the app runs on Replit and no
 * S3 bucket is configured. Buckets are private, so files are served through
 * the app. If the App has no bucket yet, uploads fall back to the database.
 */
export const createReplitStorage = (): UploadStorage => ({
  name: 'replit-app-storage',
  skipOnError: true,
  put: async ({ key, bytes }) => {
    const client = await getClient();
    const result = await client.uploadFromBytes(key, bytes);
    if (!result.ok) {
      throw new Error(
        `App Storage upload failed: ${describeError(result.error)}`
      );
    }
  },
  get: async (key) => {
    const client = await getClient();
    const exists = await client.exists(key);
    if (!exists.ok) {
      throw new Error(
        `App Storage lookup failed: ${describeError(exists.error)}`
      );
    }
    if (!exists.value) {
      return null;
    }
    const download = await client.downloadAsBytes(key);
    if (!download.ok) {
      throw new Error(
        `App Storage download failed: ${describeError(download.error)}`
      );
    }
    // The docs describe a Buffer; version 1.0.0 returns it in a one-item tuple.
    const bytes = Array.isArray(download.value)
      ? download.value[0]
      : download.value;
    return { body: new Uint8Array(bytes), contentType: contentTypeForKey(key) };
  },
  publicUrl: () => null,
});
