import { type S3Credentials, sha256Hex, signS3Request } from './sigv4';
import type { UploadStorage } from './storage-types';

export const S3_ENV_VARS = {
  bucket: 'S3_BUCKET',
  accessKeyId: 'S3_ACCESS_KEY_ID',
  secretAccessKey: 'S3_SECRET_ACCESS_KEY',
  region: 'S3_REGION',
  endpoint: 'S3_ENDPOINT',
  publicUrl: 'S3_PUBLIC_URL',
} as const;

const EMPTY_PAYLOAD_HASH = sha256Hex('');

type S3Config = S3Credentials & {
  bucket: string;
  endpoint: string;
  publicUrl: string | null;
};

const trimTrailingSlash = (url: string) => url.replace(/\/+$/, '');

/**
 * Null when S3_BUCKET is unset. Throws when it is set but the credentials
 * are missing, so a half-configured bucket fails loudly instead of quietly
 * falling back to another store.
 */
export const readS3Config = (
  env: Readonly<Record<string, string | undefined>>
): S3Config | null => {
  const bucket = env[S3_ENV_VARS.bucket];
  if (!bucket) {
    return null;
  }
  const accessKeyId = env[S3_ENV_VARS.accessKeyId];
  const secretAccessKey = env[S3_ENV_VARS.secretAccessKey];
  if (!accessKeyId || !secretAccessKey) {
    throw new Error(
      `${S3_ENV_VARS.bucket} is set, so ${S3_ENV_VARS.accessKeyId} and ${S3_ENV_VARS.secretAccessKey} are required too`
    );
  }
  const region = env[S3_ENV_VARS.region] || 'us-east-1';
  const publicUrl = env[S3_ENV_VARS.publicUrl];
  return {
    bucket,
    accessKeyId,
    secretAccessKey,
    region,
    endpoint: trimTrailingSlash(
      env[S3_ENV_VARS.endpoint] || `https://s3.${region}.amazonaws.com`
    ),
    publicUrl: publicUrl ? trimTrailingSlash(publicUrl) : null,
  };
};

/**
 * Any S3-compatible bucket (AWS S3, Cloudflare R2, MinIO, ...), addressed
 * path-style. The bucket can stay private: files are served through the
 * app unless S3_PUBLIC_URL names a public domain for them.
 */
export const createS3Storage = (config: S3Config): UploadStorage => {
  const objectUrl = (key: string) =>
    new URL(
      `${config.endpoint}/${encodeURIComponent(config.bucket)}/${encodeURIComponent(key)}`
    );
  return {
    name: 's3',
    skipOnError: false,
    put: async ({ key, bytes, contentType }) => {
      const url = objectUrl(key);
      const response = await exportFetch(url, {
        method: 'PUT',
        headers: signS3Request({
          method: 'PUT',
          url,
          headers: { 'content-type': contentType },
          payloadHash: sha256Hex(bytes),
          credentials: config,
          now: new Date(),
        }),
        body: new Uint8Array(bytes),
      });
      if (!response.ok) {
        throw new Error(
          `S3 upload failed (${response.status}): ${await response.text()}`
        );
      }
    },
    get: async (key, range) => {
      const url = objectUrl(key);
      // Players (iPhone especially) ask for byte ranges; pass them on so audio streams.
      const rangeHeader: Record<string, string> =
        range && /^bytes=\d*-\d*$/.test(range) ? { range } : {};
      const response = await exportFetch(url, {
        headers: signS3Request({
          method: 'GET',
          url,
          headers: rangeHeader,
          payloadHash: EMPTY_PAYLOAD_HASH,
          credentials: config,
          now: new Date(),
        }),
      });
      if (response.status === 404 || response.status === 403) {
        return null;
      }
      if (response.status === 416) {
        return {
          body: '',
          contentType: 'application/octet-stream',
          status: 416,
          contentRange: response.headers.get('content-range'),
        };
      }
      if (!response.ok || !response.body) {
        throw new Error(`S3 download failed (${response.status})`);
      }
      return {
        body: response.body,
        contentType:
          response.headers.get('content-type') ?? 'application/octet-stream',
        status: response.status === 206 ? 206 : 200,
        contentLength: response.headers.get('content-length'),
        contentRange: response.headers.get('content-range'),
      };
    },
    remove: async (key) => {
      const url = objectUrl(key);
      const response = await exportFetch(url, {
        method: 'DELETE',
        headers: signS3Request({
          method: 'DELETE',
          url,
          headers: {},
          payloadHash: EMPTY_PAYLOAD_HASH,
          credentials: config,
          now: new Date(),
        }),
      });
      // 204 deleted, 404 already gone
      if (!response.ok && response.status !== 404) {
        throw new Error(`S3 delete failed (${response.status}): ${await response.text()}`);
      }
    },
    publicUrl: (key) =>
      config.publicUrl
        ? `${config.publicUrl}/${encodeURIComponent(key)}`
        : null,
  };
};

import { exportFetch as exportFetch } from "../export-server-fetch";
