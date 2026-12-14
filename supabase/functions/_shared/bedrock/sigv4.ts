/**
 * AWS Signature Version 4 for one Bedrock Runtime POST, on WebCrypto alone.
 *
 * Edge functions run on Deno with no AWS SDK, and pulling the SDK in for one
 * signed POST would add megabytes to every Phil cold start. SigV4 is a fixed,
 * published algorithm, so it lives here in full and is pinned by the AWS
 * reference vector in tests/bedrock-transport.test.ts.
 *
 * Credentials come from the standard variables (AWS_ACCESS_KEY_ID,
 * AWS_SECRET_ACCESS_KEY, optional AWS_SESSION_TOKEN). A session token means the
 * same code serves temporary STS credentials, which AWS recommends over
 * long-lived keys, the day a credential vendor exists for Edge.
 */

export interface AwsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
}

export interface SignInput {
  method: 'POST';
  url: URL;
  region: string;
  service: string;
  body: string;
  headers: Record<string, string>;
  credentials: AwsCredentials;
  now: Date;
}

const encoder = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(data: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(data)));
}

async function hmac(
  key: ArrayBuffer | Uint8Array<ArrayBuffer>,
  data: string,
): Promise<ArrayBuffer> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data));
}

/** RFC 3986 encoding, which AWS requires (encodeURIComponent leaves !'()* bare). */
function rfc3986(segment: string): string {
  return encodeURIComponent(segment).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/**
 * Canonical URI for every service except S3: each segment of the already-encoded
 * path is encoded once more. A Bedrock model id such as `...-v1:0` reaches the
 * wire as `%3A` and is signed as `%253A`; signing it once gives a 403.
 */
function canonicalUri(url: URL): string {
  return url.pathname.split('/').map(rfc3986).join('/') || '/';
}

function amzDates(now: Date): { amzDate: string; dateStamp: string } {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

/**
 * Return the request headers with `x-amz-date`, optional `x-amz-security-token`,
 * and `Authorization` added. Header names are lower-cased; the caller's values
 * are kept as given.
 */
export async function signRequest(input: SignInput): Promise<Record<string, string>> {
  const { amzDate, dateStamp } = amzDates(input.now);
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(input.headers)) headers[k.toLowerCase()] = v.trim();
  headers.host = input.url.host;
  headers['x-amz-date'] = amzDate;
  if (input.credentials.sessionToken) {
    headers['x-amz-security-token'] = input.credentials.sessionToken;
  }

  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join('');
  const signedHeaders = names.join(';');
  const payloadHash = await sha256Hex(input.body);
  const canonicalRequest = [
    input.method,
    canonicalUri(input.url),
    '', // Bedrock Runtime calls carry no query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const scope = `${dateStamp}/${input.region}/${input.service}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256Hex(canonicalRequest)].join(
    '\n',
  );

  const kDate = await hmac(encoder.encode(`AWS4${input.credentials.secretAccessKey}`), dateStamp);
  const kRegion = await hmac(kDate, input.region);
  const kService = await hmac(kRegion, input.service);
  const kSigning = await hmac(kService, 'aws4_request');
  const signature = toHex(await hmac(kSigning, stringToSign));

  headers.authorization =
    `AWS4-HMAC-SHA256 Credential=${input.credentials.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return headers;
}
