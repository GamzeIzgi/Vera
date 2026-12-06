import { createHash, createHmac } from 'node:crypto';

export type S3Credentials = {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
};

export const sha256Hex = (data: string | Uint8Array) =>
  createHash('sha256').update(data).digest('hex');

const hmac = (key: string | Buffer, data: string) =>
  createHmac('sha256', key).update(data).digest();

/** RFC 3986 encoding, which SigV4 requires (encodeURIComponent leaves !'()* alone). */
const encodeRfc3986 = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );

/** SigV4 sorts by code point, not by locale. */
const compareBytes = (a: string, b: string) => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

const canonicalQuery = (url: URL) =>
  [...url.searchParams]
    .map(([key, value]) => [encodeRfc3986(key), encodeRfc3986(value)])
    .sort(
      ([a = '', b = ''], [c = '', d = '']) =>
        compareBytes(a, c) || compareBytes(b, d)
    )
    .map(([key, value]) => `${key}=${value}`)
    .join('&');

/**
 * Signs an S3 request with AWS Signature Version 4 in the Authorization
 * header (https://docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html).
 * `url` must already have its path segments percent-encoded. Hand-rolled on
 * node:crypto so the exported app needs no AWS SDK; it works with AWS S3 and
 * S3-compatible stores such as Cloudflare R2 and MinIO.
 */
export const signS3Request = ({
  method,
  url,
  headers,
  payloadHash,
  credentials,
  now,
}: {
  method: string;
  url: URL;
  headers: Record<string, string>;
  payloadHash: string;
  credentials: S3Credentials;
  now: Date;
}) => {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const signed: Record<string, string> = {
    ...Object.fromEntries(
      Object.entries(headers).map(([name, value]) => [
        name.toLowerCase(),
        value.trim().replace(/\s+/g, ' '),
      ])
    ),
    host: url.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  const names = Object.keys(signed).sort(compareBytes);
  const signedHeaders = names.join(';');
  const canonicalRequest = [
    method,
    url.pathname,
    canonicalQuery(url),
    ...names.map((name) => `${name}:${signed[name]}`),
    '',
    signedHeaders,
    payloadHash,
  ].join('\n');
  const scope = `${date}/${credentials.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const signingKey = ['s3', 'aws4_request'].reduce(
    (key, part) => hmac(key, part),
    hmac(hmac(`AWS4${credentials.secretAccessKey}`, date), credentials.region)
  );
  const signature = createHmac('sha256', signingKey)
    .update(stringToSign)
    .digest('hex');
  const { host: _host, ...requestHeaders } = signed;
  const requestHeadersWithAuth: Record<string, string> = {
    ...requestHeaders,
    authorization: `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  return requestHeadersWithAuth;
};

/**
 * A presigned URL (SigV4 in the query string) that lets a browser PUT one
 * object straight to the bucket, so large files skip the app's own request
 * size limit. Only `host` is signed and the payload is UNSIGNED-PAYLOAD, so
 * the browser may send any Content-Type. Valid for `expiresIn` seconds.
 */
export const presignS3Url = ({
  method,
  url,
  credentials,
  now,
  expiresIn,
}: {
  method: string;
  url: URL;
  credentials: S3Credentials;
  now: Date;
  expiresIn: number;
}) => {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const date = amzDate.slice(0, 8);
  const scope = `${date}/${credentials.region}/s3/aws4_request`;
  const signedUrl = new URL(url.toString());
  signedUrl.searchParams.set('X-Amz-Algorithm', 'AWS4-HMAC-SHA256');
  signedUrl.searchParams.set('X-Amz-Credential', `${credentials.accessKeyId}/${scope}`);
  signedUrl.searchParams.set('X-Amz-Date', amzDate);
  signedUrl.searchParams.set('X-Amz-Expires', String(expiresIn));
  signedUrl.searchParams.set('X-Amz-SignedHeaders', 'host');
  const canonicalRequest = [
    method,
    signedUrl.pathname,
    canonicalQuery(signedUrl),
    `host:${signedUrl.host}`,
    '',
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const signingKey = ['s3', 'aws4_request'].reduce(
    (key, part) => hmac(key, part),
    hmac(hmac(`AWS4${credentials.secretAccessKey}`, date), credentials.region)
  );
  const signature = createHmac('sha256', signingKey)
    .update(stringToSign)
    .digest('hex');
  signedUrl.searchParams.set('X-Amz-Signature', signature);
  return signedUrl.toString();
};
