import { randomUUID } from 'node:crypto';
import { getUserId } from '@/app/api/utils/authUser';
import { readS3Config } from '@/lib/uploads/s3-storage';
import { presignS3Url } from '@/lib/uploads/sigv4';
import { MAX_DOCUMENT_BYTES, MAX_DOCUMENT_MB } from '@/lib/uploads/document-limits';

const UPLOAD_EXTENSIONS = ['pdf', 'pptx', 'docx', 'txt', 'md', 'rtf', 'jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'];

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/upload/presign — { fileName, size } → a short-lived URL the browser
// PUTs the document to directly (R2), plus the public URL to save afterwards.
// Large files can't pass through a Vercel function (4.5 MB body limit).
export async function POST(request: Request) {
  const userId = await getUserId();
  if (!userId) {
    return Response.json({ error: 'Your session has expired. Please sign in again.' }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { fileName?: unknown; size?: unknown };
  const fileName = typeof body.fileName === 'string' ? body.fileName.toLowerCase() : '';
  const size = typeof body.size === 'number' ? body.size : 0;
  const ext = UPLOAD_EXTENSIONS.find((e) => fileName.endsWith(`.${e}`)) ?? null;
  if (!ext) {
    return Response.json(
      { error: 'Supported files: PDF, Word (.docx), PowerPoint (.pptx), TXT, Markdown, RTF and photos (JPG, PNG, HEIC).' },
      { status: 400 }
    );
  }
  if (size <= 0 || size > MAX_DOCUMENT_BYTES) {
    return Response.json(
      { error: `The file is too large. The maximum is ${MAX_DOCUMENT_MB} MB.` },
      { status: 413 }
    );
  }
  const config = readS3Config(process.env);
  if (!config || !config.publicUrl) {
    // No direct-to-bucket upload here; the browser falls back to /api/upload.
    return Response.json({ error: 'Direct upload is not available.' }, { status: 501 });
  }
  const key = `${randomUUID()}.${ext}`;
  const objectUrl = new URL(
    `${config.endpoint}/${encodeURIComponent(config.bucket)}/${encodeURIComponent(key)}`
  );
  const uploadUrl = presignS3Url({
    method: 'PUT',
    url: objectUrl,
    credentials: config,
    now: new Date(),
    expiresIn: 600,
  });
  return Response.json({ uploadUrl, fileUrl: `${config.publicUrl}/${encodeURIComponent(key)}` });
}
