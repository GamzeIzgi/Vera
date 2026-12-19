// Audio and other files are stored in Cloudflare R2 and their public r2.dev address is
// saved with each part. Some networks block r2.dev (Turkish ISPs, for example: the
// phone can't even open a secure connection), so players are given the app's own
// address for the same file instead (/api/upload/<key>, served from R2 by the app).
import { isUploadKey, UPLOADS_ROUTE } from "@/lib/uploads/storage";

function storedFileKey(url: string): string | null {
  // oxlint-disable-next-line node/no-process-env
  const base = (process.env.S3_PUBLIC_URL || "").replace(/\/+$/, "");
  let rest: string | null = null;
  if (base && url.startsWith(base + "/")) rest = url.slice(base.length + 1);
  else {
    const m = url.match(/^https:\/\/[a-z0-9-]+\.r2\.dev\/([^/?#]+)$/i);
    if (m) rest = m[1];
  }
  if (!rest) return null;
  const key = decodeURIComponent(rest);
  return isUploadKey(key) ? key : null;
}

/** The address a player should use for a stored file (unchanged when it isn't one). */
export function servedFileUrl(url: string | null, origin: string): string | null {
  if (!url) return url;
  const key = storedFileKey(url);
  return key ? `${origin}${UPLOADS_ROUTE}/${encodeURIComponent(key)}` : url;
}
