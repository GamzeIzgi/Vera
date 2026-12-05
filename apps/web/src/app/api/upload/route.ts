import { readLimitedBytes, TooLargeError } from '../../../lib/public-fetch';
import {
  saveUpload,
  type UploadSource,
} from '../../../lib/uploads/save-upload';
import { MAX_UPLOAD_BYTES } from '../../../lib/uploads/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const badRequest = (error: string) => Response.json({ error }, { status: 400 });

/** Room for base64 and multipart overhead around a maximum-size file. */
const MAX_REQUEST_BYTES = Math.ceil(MAX_UPLOAD_BYTES * 1.4);

const tooLarge = () =>
  Response.json({ error: 'Upload failed: File too large.' }, { status: 413 });

const parseJson = (body: Buffer) => {
  try {
    const parsed: unknown = JSON.parse(body.toString('utf8'));
    return parsed;
  } catch (_error) {
    return null;
  }
};

const readJsonSource = (body: Buffer): UploadSource | null => {
  const parsed = parseJson(body);
  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  if (
    'base64' in parsed &&
    typeof parsed.base64 === 'string' &&
    parsed.base64
  ) {
    return { kind: 'base64', base64: parsed.base64 };
  }
  if ('url' in parsed && typeof parsed.url === 'string' && parsed.url) {
    return { kind: 'url', url: parsed.url };
  }
  return null;
};

const readMultipartSource = async ({
  body,
  contentType,
}: {
  body: Buffer;
  contentType: string;
}): Promise<UploadSource | null> => {
  let form: FormData;
  try {
    form = await new Response(new Uint8Array(body), {
      headers: { 'content-type': contentType },
    }).formData();
  } catch (_error) {
    return null;
  }
  const file = form.get('file');
  if (!(file instanceof Blob)) {
    return null;
  }
  return {
    kind: 'bytes',
    bytes: Buffer.from(await file.arrayBuffer()),
    contentType: file.type || null,
  };
};

const readSource = async ({
  body,
  contentType,
}: {
  body: Buffer;
  contentType: string;
}): Promise<UploadSource | null> => {
  if (contentType.startsWith('multipart/form-data')) {
    return readMultipartSource({ body, contentType });
  }
  if (contentType.startsWith('application/json')) {
    return readJsonSource(body);
  }
  return { kind: 'bytes', bytes: body, contentType: null };
};

/**
 * Receives uploads from `useUpload` (web and mobile): multipart `file`,
 * JSON `{ url }` or `{ base64 }`, or raw bytes. Responds `{ url, mimeType }`
 * like Anything's upload service. Anyone who can reach the app can upload,
 * as before; add your own auth check here if that's not what you want.
 */
export async function POST(request: Request) {
  // Content-Length is optional (chunked bodies), so the read below enforces
  // the limit too; this only turns honest oversized requests away early.
  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_REQUEST_BYTES) {
    return tooLarge();
  }
  let body: Buffer;
  try {
    body = await readLimitedBytes({
      body: request.body,
      maxBytes: MAX_REQUEST_BYTES,
    });
  } catch (error) {
    if (error instanceof TooLargeError) {
      return tooLarge();
    }
    throw error;
  }
  const source = await readSource({
    body,
    contentType: request.headers.get('content-type') ?? '',
  });
  if (!source) {
    return badRequest('Upload failed: send a file, url or base64');
  }
  // oxlint-disable-next-line node/no-process-env
  const result = await saveUpload({ source, env: process.env });
  return result.ok
    ? Response.json({ url: result.url, mimeType: result.mimeType })
    : Response.json({ error: result.error }, { status: result.status });
}
