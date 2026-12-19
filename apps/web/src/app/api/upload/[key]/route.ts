// The exported app has no structured logger; console output is its server log.
/* oxlint-disable no-console */
import {
  getUploadStorages,
  isUploadKey,
} from '../../../../lib/uploads/storage';
import type { StoredFile } from '../../../../lib/uploads/storage-types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Types browsers may render inline; anything else (HTML, SVG, ...) downloads. */
const INLINE_TYPE_PATTERN =
  /^(?:image\/(?:png|jpeg|gif|webp|avif|heic)|video\/|audio\/|application\/pdf$|text\/plain$)/;

type RouteContext = { params: Promise<{ key: string }> };

/**
 * Serves stored uploads. Files are user content on the app's own origin, so
 * they are sandboxed and never sniffed, and active types are downloaded
 * rather than rendered.
 */
export async function GET(request: Request, { params }: RouteContext) {
  const { key } = await params;
  if (!isUploadKey(key)) {
    return new Response('Not found', { status: 404 });
  }
  // oxlint-disable-next-line node/no-process-env
  const storages = getUploadStorages(process.env);
  let file: StoredFile | null = null;
  for (const storage of storages) {
    try {
      // Sequential on purpose: the first store holds almost every file.
      file = await storage.get(key, request.headers.get('range'));
    } catch (error) {
      console.error(
        `[uploads] could not read ${key} from ${storage.name}`,
        error
      );
      if (storage.skipOnError) {
        continue;
      }
      return new Response('Upload unavailable', { status: 502 });
    }
    if (file) {
      break;
    }
  }
  if (!file) {
    return new Response('Not found', { status: 404 });
  }
  return new Response(file.body, {
    status: file.status ?? 200,
    headers: {
      'content-type': file.contentType,
      'accept-ranges': 'bytes',
      ...(file.contentLength && { 'content-length': file.contentLength }),
      ...(file.contentRange && { 'content-range': file.contentRange }),
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      // Audio/video open in the browser's own player page, which a "default-src 'none'"
      // policy blocks from loading the file itself (endless spinner in Safari). They are
      // not active content, so they get no policy; everything else stays sandboxed.
      ...(!/^(audio|video)\//.test(file.contentType) && {
        'content-security-policy': "sandbox; default-src 'none'",
      }),
      ...(!INLINE_TYPE_PATTERN.test(file.contentType) && {
        'content-disposition': `attachment; filename="${key}"`,
      }),
    },
  });
}
