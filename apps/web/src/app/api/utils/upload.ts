import {
  saveUpload,
  type UploadSource,
} from '../../../lib/uploads/save-upload';

interface UploadInput {
  url?: string;
  buffer?: Buffer;
  /** Content type of `buffer`; detected from its bytes when omitted. */
  contentType?: string;
  base64?: string;
}

interface UploadResult {
  url?: string;
  mimeType: string | null;
  error?: string;
}

const toSource = ({
  url,
  buffer,
  contentType,
  base64,
}: UploadInput): UploadSource | null => {
  if (buffer) {
    return { kind: 'bytes', bytes: buffer, contentType: contentType ?? null };
  }
  if (base64) {
    return { kind: 'base64', base64 };
  }
  return url ? { kind: 'url', url } : null;
};

/**
 * Stores a file from a buffer, base64 string (or data URL) or public URL and
 * returns the URL it is served from. Uses S3-compatible storage when
 * S3_BUCKET is set and the app's database otherwise; see MIGRATION.md
 * ("File uploads"). Returns `{ error }` instead of throwing.
 */
async function upload(input: UploadInput): Promise<UploadResult> {
  const source = toSource(input);
  if (!source) {
    return {
      mimeType: null,
      error: 'Upload failed: pass url, buffer or base64',
    };
  }
  // oxlint-disable-next-line node/no-process-env
  const result = await saveUpload({ source, env: process.env });
  return result.ok
    ? { url: result.url, mimeType: result.mimeType }
    : { mimeType: null, error: result.error };
}

export { upload };
export default upload;
