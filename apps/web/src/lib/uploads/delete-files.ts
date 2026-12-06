import { readS3Config } from './s3-storage';
import { getUploadStorages, isUploadKey, UPLOADS_ROUTE } from './storage';

type Env = Readonly<Record<string, string | undefined>>;

const DELETE_PARALLEL = 8;

/**
 * The storage key of a file this app stored, from its URL (the bucket's public URL or
 * the app's own /api/upload/<key> route). Null for anything else, e.g. a web page link.
 */
export const uploadKeyFromUrl = (fileUrl: string, env: Env): string | null => {
  const publicUrl = readS3Config(env)?.publicUrl;
  let key: string | null = null;
  if (publicUrl && fileUrl.startsWith(`${publicUrl}/`)) {
    key = fileUrl.slice(publicUrl.length + 1);
  } else {
    try {
      const path = new URL(fileUrl, 'http://x').pathname;
      if (path.startsWith(`${UPLOADS_ROUTE}/`)) key = path.slice(UPLOADS_ROUTE.length + 1);
    } catch {
      return null;
    }
  }
  if (!key) return null;
  key = decodeURIComponent(key.split(/[?#]/)[0]);
  return isUploadKey(key) ? key : null;
};

/**
 * Deletes stored files (uploaded documents, page images, audio) by URL, from every store
 * that may hold them. Best effort: failures are logged, never thrown, so deleting a
 * document or an account always completes. Returns how many keys were processed.
 */
export const deleteStoredFiles = async (urls: Iterable<string>, env: Env = process.env) => {
  const keys = [...new Set([...urls].map((u) => uploadKeyFromUrl(u, env)).filter((k): k is string => !!k))];
  if (keys.length === 0) return 0;
  const stores = getUploadStorages(env).filter((s) => s.remove);
  let next = 0;
  const worker = async () => {
    while (next < keys.length) {
      const key = keys[next++];
      for (const store of stores) {
        try {
          await store.remove!(key);
        } catch (error) {
          console.warn(`Could not delete ${key} from ${store.name}`, error);
        }
      }
    }
  };
  await Promise.all(Array.from({ length: DELETE_PARALLEL }, worker));
  return keys.length;
};
