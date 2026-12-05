import * as React from 'react';

interface UploadInputReactNative {
  reactNativeAsset: { uri: string; name?: string | null; mimeType?: string | null; file?: File };
}

interface UploadInputUrl {
  url: string;
}

interface UploadInputBase64 {
  base64: string;
}

interface UploadInputBuffer {
  buffer: Buffer;
}

type UploadInput = UploadInputReactNative | UploadInputUrl | UploadInputBase64 | UploadInputBuffer;

interface UploadResult {
  url?: string;
  mimeType?: string | null;
  error?: string;
}

interface UploadHookResult {
  loading: boolean;
}

/** The web app's upload route (apps/web/src/app/api/upload/route.ts). */
function getUploadUrl() {
  const appUrl = process.env.EXPO_PUBLIC_APP_URL;
  if (!appUrl) {
    throw new Error('Upload failed: EXPO_PUBLIC_APP_URL is not set');
  }
  return `${appUrl.replace(/\/+$/, '')}/api/upload`;
}

async function readResult(status: number, body: string): Promise<UploadResult> {
  if (status === 413) {
    throw new Error('Upload failed: File too large.');
  }
  let data: { url?: string; mimeType?: string | null; error?: string } = {};
  try {
    data = JSON.parse(body);
  } catch (_error) {
    throw new Error(`Upload failed (${status}): invalid response from upload route`);
  }
  if (status < 200 || status >= 300 || !data.url) {
    throw new Error(data.error ?? `Upload failed (${status})`);
  }
  return { url: data.url, mimeType: data.mimeType || null };
}

async function post(body: BodyInit, contentType: string | null): Promise<UploadResult> {
  const response = await globalThis.fetch(getUploadUrl(), {
    method: 'POST',
    headers: contentType ? { 'Content-Type': contentType } : {},
    body,
  });
  return readResult(response.status, await response.text());
}

function useUpload(): [(input: UploadInput) => Promise<UploadResult>, UploadHookResult] {
  const [loading, setLoading] = React.useState(false);
  const upload = React.useCallback(async (input: UploadInput): Promise<UploadResult> => {
    try {
      setLoading(true);
      if ('reactNativeAsset' in input && input.reactNativeAsset) {
        const asset = input.reactNativeAsset;
        if (asset.file) {
          const formData = new FormData();
          formData.append('file', asset.file);
          return await post(formData, null);
        }
        const FileSystem = require('expo-file-system/legacy');
        const result = await FileSystem.uploadAsync(getUploadUrl(), asset.uri, {
          httpMethod: 'POST',
          uploadType: FileSystem.FileSystemUploadType.MULTIPART,
          fieldName: 'file',
          mimeType: asset.mimeType ?? undefined,
        });
        return await readResult(result.status, result.body);
      }
      if ('url' in input) {
        return await post(JSON.stringify({ url: input.url }), 'application/json');
      }
      if ('base64' in input) {
        return await post(JSON.stringify({ base64: input.base64 }), 'application/json');
      }
      return await post(input.buffer as unknown as BodyInit, 'application/octet-stream');
    } catch (uploadError) {
      if (uploadError instanceof Error) {
        return { error: uploadError.message };
      }
      return { error: 'Upload failed' };
    } finally {
      setLoading(false);
    }
  }, []);

  return [upload, { loading }];
}

export { useUpload };
export default useUpload;
