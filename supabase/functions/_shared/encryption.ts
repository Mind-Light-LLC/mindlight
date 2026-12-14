// Shared encryption utilities for QuickBooks token security
// Uses AES-256-GCM for encryption/decryption

const ALGORITHM = 'AES-GCM';

// Get encryption key from environment (must be 32 bytes for AES-256)
async function getEncryptionKey(): Promise<CryptoKey> {
  const keyString = Deno.env.get('TOKEN_ENCRYPTION_KEY');
  if (!keyString) {
    throw new Error('TOKEN_ENCRYPTION_KEY environment variable not set');
  }

  // Convert base64 key to bytes
  const keyBytes = Uint8Array.from(atob(keyString), (c) => c.charCodeAt(0));

  return await crypto.subtle.importKey('raw', keyBytes, { name: ALGORITHM }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/**
 * Encrypt a token using AES-256-GCM
 * Returns base64 encoded string: iv:ciphertext:tag
 */
export async function encryptToken(plainText: string): Promise<string> {
  const key = await getEncryptionKey();

  // Generate random IV (12 bytes for GCM)
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // Encode plaintext
  const encoder = new TextEncoder();
  const data = encoder.encode(plainText);

  // Encrypt
  const encrypted = await crypto.subtle.encrypt({ name: ALGORITHM, iv }, key, data);

  // Combine IV and ciphertext, encode as base64
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), iv.length);

  return btoa(String.fromCharCode(...combined));
}

/**
 * Decrypt a token that was encrypted with encryptToken
 */
export async function decryptToken(encryptedData: string): Promise<string> {
  const key = await getEncryptionKey();

  // Decode base64
  const combined = Uint8Array.from(atob(encryptedData), (c) => c.charCodeAt(0));

  // Extract IV (first 12 bytes) and ciphertext
  const iv = combined.slice(0, 12);
  const ciphertext = combined.slice(12);

  // Decrypt
  const decrypted = await crypto.subtle.decrypt({ name: ALGORITHM, iv }, key, ciphertext);

  // Decode to string
  const decoder = new TextDecoder();
  return decoder.decode(decrypted);
}

/**
 * Check if a value appears to be encrypted (base64 with sufficient length)
 */
export function isEncrypted(value: string): boolean {
  // Encrypted tokens should be base64 and at least 50 chars (12 byte IV + token + tag)
  if (!value || value.length < 50) return false;
  try {
    atob(value);
    return true;
  } catch {
    return false;
  }
}
