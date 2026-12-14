import type { AssetIssue, AssetIssueCode, AssetResult } from './types';

class AssetFailure extends Error {
  constructor(readonly issue: AssetIssue) {
    super(issue.message);
  }
}
export function fail(code: AssetIssueCode, message: string): never {
  throw new AssetFailure({ code, message });
}
export function failedResult<T>(error: unknown, fallback: AssetIssue): AssetResult<T> {
  return { value: null, issues: [error instanceof AssetFailure ? error.issue : fallback] };
}
export async function sha256(bytes: Uint8Array): Promise<string> {
  try {
    if (!globalThis.crypto?.subtle) throw new Error('Unavailable');
    const hash = await globalThis.crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer);
    return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return fail(
      'ASSET_CRYPTO_UNAVAILABLE',
      'Asset verification is unavailable. Reopen Mind Light in a supported secure browser.',
    );
  }
}
export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(binary);
}
