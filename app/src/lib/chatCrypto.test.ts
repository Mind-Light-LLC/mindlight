import { describe, it, expect, vi, beforeEach } from 'vitest';
import { encryptMessage, decryptMessage, decryptMessages, isEncrypted } from './chatCrypto';

// Polyfill TextEncoder/TextDecoder for node environment if needed, but Vitest usually has it
describe('chatCrypto', () => {
  const nonprofitId = '123e4567-e89b-12d3-a456-426614174000'; // Mock UUID

  it('encrypts a plaintext message into an ENC: prefixed string', async () => {
    const plaintext = 'Top secret grant strategy';

    const encrypted = await encryptMessage(plaintext, nonprofitId);

    expect(encrypted).toBeDefined();
    expect(encrypted).not.toBe(plaintext);
    expect(encrypted.startsWith('ENC:')).toBe(true);
  });

  it('decrypts an encrypted message back to plaintext', async () => {
    const plaintext = 'Hello team!';

    const encrypted = await encryptMessage(plaintext, nonprofitId);
    const decrypted = await decryptMessage(encrypted, nonprofitId);

    expect(decrypted).toBe(plaintext);
  });

  it('returns plaintext as-is if passed to decryptMessage without ENC: prefix', async () => {
    const plaintext = 'Plain old message';

    const decrypted = await decryptMessage(plaintext, nonprofitId);

    expect(decrypted).toBe(plaintext);
  });

  it('decryptMessages handles arrays of mixed messages properly', async () => {
    const messages = [
      { id: 1, content: 'Regular message' },
      { id: 2, content: await encryptMessage('Encrypted payload 1', nonprofitId) },
      { id: 3, content: await encryptMessage('Encrypted payload 2', nonprofitId) },
    ];

    const decryptedArray = await decryptMessages(messages, nonprofitId);

    expect(decryptedArray).toHaveLength(3);
    expect(decryptedArray[0].content).toBe('Regular message');
    expect(decryptedArray[0]._encrypted).toBe(false);

    expect(decryptedArray[1].content).toBe('Encrypted payload 1');
    expect(decryptedArray[1]._encrypted).toBe(true);

    expect(decryptedArray[2].content).toBe('Encrypted payload 2');
    expect(decryptedArray[2]._encrypted).toBe(true);
  });

  it('isEncrypted identifies encrypted messages', () => {
    expect(isEncrypted('ENC:somebase64')).toBe(true);
    expect(isEncrypted('Plain text')).toBe(false);
    expect(isEncrypted(null)).toBe(false);
  });

  it('fails to decrypt if wrong nonprofitId is used', async () => {
    const plaintext = 'Secret intel';
    const encrypted = await encryptMessage(plaintext, nonprofitId);

    // Attempt to decrypt with a different org ID
    const result = await decryptMessage(encrypted, 'different-org-id');

    expect(result).toBe('[Encrypted message: unable to decrypt]');
  });

  // The header comment in chatCrypto.ts and the team chat copy say Mind Light can read
  // these messages. This is why: a reader holding only the organization id and the public
  // salt, and none of this module's state, opens a stored message. It also pins the stored
  // format, so a change that would strand stored messages fails here first. When a key the
  // nonprofit holds replaces this scheme, this test should fail: update that comment and
  // the copy with it.
  it('opens a stored message with nothing but the organization id', async () => {
    const stored = await encryptMessage('Board salary discussion', nonprofitId);
    const bytes = Uint8Array.from(atob(stored.slice('ENC:'.length)), (c) => c.charCodeAt(0));
    const encoder = new TextEncoder();
    const material = await crypto.subtle.importKey(
      'raw',
      encoder.encode(nonprofitId),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    const key = await crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: encoder.encode('mindlight-team-chat-v1'),
        iterations: 100000,
        hash: 'SHA-256',
      },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, 12) },
      key,
      bytes.slice(12),
    );

    expect(new TextDecoder().decode(plain)).toBe('Board salary discussion');
  });
});
