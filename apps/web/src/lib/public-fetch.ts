// The exported app has no structured logger; console output is its server log.
/* oxlint-disable no-console */
import { lookup as dnsLookup } from 'node:dns';
import { isIP, type LookupFunction } from 'node:net';
import { Agent } from 'undici';

const MAX_REDIRECTS = 5;

const IPV4_BLOCKED_RANGES: Array<[number, number, number]> = [
  // [first octet, second octet min, second octet max]; -1 means any.
  [0, -1, -1],
  [10, -1, -1],
  [100, 64, 127],
  [127, -1, -1],
  [169, 254, 254],
  [172, 16, 31],
  [192, 168, 168],
  [198, 18, 19],
];

const isPrivateIPv4 = (address: string) => {
  const octets = address.split('.').map(Number);
  const [first = 0, second = 0] = octets;
  if (first >= 224) {
    return true;
  }
  if (first === 192 && second === 0 && octets[2] === 0) {
    return true;
  }
  return IPV4_BLOCKED_RANGES.some(
    ([rangeFirst, min, max]) =>
      first === rangeFirst && (min === -1 || (second >= min && second <= max))
  );
};

/** `::ffff:127.0.0.1`, which URL parsing normalizes to `::ffff:7f00:1`. */
const getMappedIPv4 = (address: string) => {
  const dotted = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address)?.[1];
  if (dotted) {
    return dotted;
  }
  const hex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(address);
  if (!hex?.[1] || !hex[2]) {
    return null;
  }
  const high = Number.parseInt(hex[1], 16);
  const low = Number.parseInt(hex[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
};

/**
 * Loopback, link-local (cloud metadata), private, CGNAT and multicast
 * addresses. Without a proxy the request comes from this server, so these
 * would otherwise expose services only it can reach.
 */
export const isPrivateAddress = (address: string) => {
  const normalized = address.toLowerCase().replace(/^\[|\]$/g, '');
  if (isIP(normalized) === 4) {
    return isPrivateIPv4(normalized);
  }
  const mappedIPv4 = getMappedIPv4(normalized);
  if (mappedIPv4) {
    return isPrivateIPv4(mappedIPv4);
  }
  return (
    normalized === '::' ||
    normalized === '::1' ||
    /^f[cd]/.test(normalized) ||
    /^fe[89ab]/.test(normalized) ||
    normalized.startsWith('ff')
  );
};

/** Thrown when a URL points at this server's own network. */
export class BlockedUrlError extends Error {}

/**
 * Resolves like `dns.lookup`, but fails when any address is private. It runs
 * inside the connection, so the request goes to the address that was checked
 * and a host can't pass a separate check and then resolve elsewhere.
 */
export const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, '', 0);
      return;
    }
    const first = addresses[0];
    if (!first || addresses.some(({ address }) => isPrivateAddress(address))) {
      callback(
        new BlockedUrlError(
          `Refusing to fetch private address for ${hostname}`
        ),
        '',
        0
      );
      return;
    }
    if (options.all) {
      callback(null, addresses);
      return;
    }
    callback(null, first.address, first.family);
  });
};

/** Connects only to public addresses; Node skips `lookup` for IP literals. */
const publicAgent = new Agent({ connect: { lookup: publicLookup } });

const assertPublicUrl = (url: URL) => {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BlockedUrlError(`Unsupported protocol ${url.protocol}`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && isPrivateAddress(host)) {
    throw new BlockedUrlError(`Refusing to fetch private address ${host}`);
  }
};

/** `fetch` reports connection errors as `TypeError: fetch failed`. */
const unwrapBlockedError = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'cause' in error &&
  error.cause instanceof BlockedUrlError
    ? error.cause
    : error;

/**
 * Fetches a URL someone else chose (a page to scrape, a file to upload) from
 * this server, refusing private addresses on every redirect hop: IP literals
 * up front, hostnames in the connection's DNS lookup.
 */
export const fetchPublicUrl = async ({
  url,
  headers,
  signal,
}: {
  url: URL;
  headers: Record<string, string>;
  signal: AbortSignal | null;
}) => {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    assertPublicUrl(current);
    // `dispatcher` is Node's fetch extension, missing from the DOM types.
    const init: RequestInit & { dispatcher: Agent } = {
      headers,
      redirect: 'manual',
      signal,
      dispatcher: publicAgent,
    };
    let response: Response;
    try {
      response = await exportFetch(current, init);
    } catch (error) {
      throw unwrapBlockedError(error);
    }
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      response.body?.cancel().catch((error: unknown) => {
        console.warn('Could not discard a redirect body', error);
      });
      current = new URL(location, current);
      continue;
    }
    return response;
  }
  throw new Error(`More than ${MAX_REDIRECTS} redirects`);
};

/** Thrown by `readLimitedBytes` when a body exceeds its limit. */
export class TooLargeError extends Error {}

/**
 * Reads a request or response body, giving up once it passes `maxBytes`, so
 * a body without (or lying about) Content-Length can't fill memory.
 */
export const readLimitedBytes = async ({
  body,
  maxBytes,
}: {
  body: ReadableStream<Uint8Array> | null;
  maxBytes: number;
}) => {
  if (!body) {
    return Buffer.alloc(0);
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      return Buffer.concat(chunks);
    }
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel();
      throw new TooLargeError(`Body is larger than ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
};

import { exportFetch as exportFetch } from "./export-server-fetch";
