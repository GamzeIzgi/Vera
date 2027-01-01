/**
 * The text of a listen as a Word file: saved in the cache, then handed to the iPhone's
 * share sheet (Save to Files, Mail, Word…).
 */
import { Directory, File, Paths } from 'expo-file-system';
import { authFetch } from '@/utils/auth/getSession';
import { t, tServer } from '@/i18n';

/** Downloads the file and returns its local address; throws with the server's message. */
export async function downloadText(narrationId: string): Promise<string> {
  let res: Response;
  try {
    res = await authFetch(`/api/narrations/${narrationId}/text`);
  } catch {
    throw new Error(t('No connection. Check your internet and try again.'));
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(tServer((data && data.error) || `Something went wrong (${res.status}).`));
  }
  const named = res.headers.get('content-disposition')?.match(/filename\*=UTF-8''([^;]+)/);
  const name = (named ? decodeURIComponent(named[1]) : 'HeyVera.docx').replace(/[/\\]/g, ' ');
  const bytes = new Uint8Array(await res.arrayBuffer());
  const dir = new Directory(Paths.cache, 'texts');
  dir.create({ intermediates: true, idempotent: true });
  const file = new File(dir, name);
  if (file.exists) file.delete();
  file.create();
  file.write(bytes);
  return file.uri;
}
