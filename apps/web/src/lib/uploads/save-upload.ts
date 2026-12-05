// The exported app has no structured logger; console output is its server log.
/* oxlint-disable no-console */
import {
  BlockedUrlError,
  fetchPublicUrl,
  readLimitedBytes,
  TooLargeError,
} from '../public-fetch';
import {
  createUploadKey,
  getUploadStorages,
  getUploadUrl,
  MAX_UPLOAD_BYTES,
} from './storage';
import type { UploadStorage } from './storage-types';

type Env = Readonly<Record<string, string | undefined>>;

/** What the upload helpers accept: exactly one source. */
export type UploadSource =
  | { kind: 'bytes'; bytes: Buffer; contentType: string | null }
  | { kind: 'base64'; base64: string }
  | { kind: 'url'; url: string };

export type SaveUploadResult =
  | { ok: true; url: string; mimeType: string }
  | { ok: false; status: number; error: string };

const MAGIC_NUMBERS: Array<{ type: string; bytes: number[]; offset: number }> =
  [
    { type: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47], offset: 0 },
    { type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff], offset: 0 },
    { type: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38], offset: 0 },
    { type: 'application/pdf', bytes: [0x25, 0x50, 0x44, 0x46], offset: 0 },
    { type: 'image/webp', bytes: [0x57, 0x45, 0x42, 0x50], offset: 8 },
    { type: 'audio/wav', bytes: [0x57, 0x41, 0x56, 0x45], offset: 8 },
    { type: 'audio/mpeg', bytes: [0x49, 0x44, 0x33], offset: 0 },
  ];

/** Best-effort type for bytes that arrived without one. */
export const sniffContentType = (bytes: Buffer) => {
  const match = MAGIC_NUMBERS.find(({ bytes: signature, offset }) =>
    signature.every((byte, index) => bytes[offset + index] === byte)
  );
  if (match) {
    return match.type;
  }
  const brand = bytes.subarray(4, 12).toString('latin1');
  if (brand.startsWith('ftypheic') || brand.startsWith('ftypheix')) {
    return 'image/heic';
  }
  if (brand.startsWith('ftypavif')) {
    return 'image/avif';
  }
  if (brand.startsWith('ftypqt')) {
    return 'video/quicktime';
  }
  if (brand.startsWith('ftyp')) {
    return 'video/mp4';
  }
  const head = bytes.subarray(0, 256).toString('utf8').trimStart();
  if (
    head.startsWith('<svg') ||
    (head.startsWith('<?xml') && head.includes('<svg'))
  ) {
    return 'image/svg+xml';
  }
  return 'application/octet-stream';
};

const normalizeContentType = (value: string | null) => {
  const type = value?.split(';')[0]?.trim().toLowerCase();
  return type && type !== 'application/octet-stream' ? type : null;
};

class UploadInputError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

const tooLarge = () =>
  new UploadInputError(
    413,
    `Upload failed: File too large (max ${MAX_UPLOAD_BYTES / 1024 / 1024} MB).`
  );

const DATA_URL_PATTERN = /^data:([^;,]+)?(?:;[^,]*)?;base64,/;

const readSource = async (source: UploadSource) => {
  switch (source.kind) {
    case 'bytes':
      return {
        bytes: source.bytes,
        contentType: normalizeContentType(source.contentType),
      };
    case 'base64': {
      const dataUrl = DATA_URL_PATTERN.exec(source.base64);
      const encoded = dataUrl
        ? source.base64.slice(dataUrl[0].length)
        : source.base64;
      // Base64 is 4/3 the size of the bytes it encodes.
      if (encoded.length * 0.75 > MAX_UPLOAD_BYTES) {
        throw tooLarge();
      }
      return {
        bytes: Buffer.from(encoded, 'base64'),
        contentType: normalizeContentType(dataUrl?.[1] ?? null),
      };
    }
    case 'url': {
      let url: URL;
      try {
        url = new URL(source.url);
      } catch (_error) {
        throw new UploadInputError(400, 'Upload failed: invalid url');
      }
      const response = await fetchPublicUrl({ url, headers: {}, signal: null });
      if (!response.ok) {
        throw new UploadInputError(
          400,
          `Upload failed: fetching the url returned ${response.status}`
        );
      }
      return {
        bytes: await readLimitedBytes({
          body: response.body,
          maxBytes: MAX_UPLOAD_BYTES,
        }),
        contentType: normalizeContentType(response.headers.get('content-type')),
      };
    }
    default: {
      const exhaustiveCheck: never = source;
      return exhaustiveCheck;
    }
  }
};

/**
 * Writes to the first store that accepts the file. Stores the app chose on
 * its own (`skipOnError`) hand over to the next one when they fail.
 */
const putInFirstAvailable = async ({
  storages,
  file,
}: {
  storages: UploadStorage[];
  file: Parameters<UploadStorage['put']>[0];
}) => {
  for (const [index, storage] of storages.entries()) {
    try {
      // Sequential on purpose: later stores are only fallbacks.
      await storage.put(file);
      return storage;
    } catch (error) {
      if (!storage.skipOnError || index === storages.length - 1) {
        throw error;
      }
      console.warn(
        `[uploads] ${storage.name} failed, using ${storages[index + 1]?.name}`,
        error
      );
    }
  }
  throw new Error('No upload storage is configured');
};

/**
 * Stores an upload and returns its URL, the way Anything's upload service
 * did. Never throws: failures come back as `{ ok: false, status, error }`.
 */
export const saveUpload = async ({
  source,
  env,
}: {
  source: UploadSource;
  env: Env;
}): Promise<SaveUploadResult> => {
  try {
    const storages = getUploadStorages(env);
    if (storages.length === 0) {
      return {
        ok: false,
        status: 500,
        error:
          'File uploads are not configured. Set DATABASE_URL or S3_BUCKET; see MIGRATION.md ("File uploads").',
      };
    }
    const { bytes, contentType } = await readSource(source);
    if (bytes.length > MAX_UPLOAD_BYTES) {
      throw tooLarge();
    }
    if (bytes.length === 0) {
      throw new UploadInputError(400, 'Upload failed: the file is empty');
    }
    const mimeType = contentType ?? sniffContentType(bytes);
    const key = createUploadKey(mimeType);
    const storage = await putInFirstAvailable({
      storages,
      file: { key, bytes, contentType: mimeType },
    });
    return { ok: true, url: getUploadUrl({ storage, key, env }), mimeType };
  } catch (error) {
    if (error instanceof UploadInputError) {
      return { ok: false, status: error.status, error: error.message };
    }
    if (error instanceof TooLargeError) {
      const { status, message } = tooLarge();
      return { ok: false, status, error: message };
    }
    if (error instanceof BlockedUrlError) {
      return { ok: false, status: 400, error: 'Upload failed: invalid url' };
    }
    console.error('[uploads] upload failed', error);
    return { ok: false, status: 500, error: 'Upload failed' };
  }
};
