// ═══════════════════════════════════════════════════════════════════════════════
// Team chat encryption: AES-256-GCM in the browser, keyed by the organization id.
// It is not end-to-end, and it does not keep messages from Mind Light.
//
// What it does: before a message is written to `team_messages.content`, the browser
// encrypts it with a key derived by PBKDF2 from the nonprofit's id and the fixed salt
// below, and stores `ENC:` plus base64(iv + ciphertext).
//
// What that protects against: casual reads of raw rows. Someone browsing the table,
// an export or a log line sees `ENC:...`, not the message.
//
// What it does not protect against: anyone who knows the organization id and can get
// the rows. The id is not a secret. It is the text primary key of `nonprofits`, it is
// stored in the same row (`team_messages.nonprofit_id`), and about 107 columns, the
// policies and every storage path key on it (src/api/domains/nonprofitsPublicId.ts).
// So Mind Light, its servers and anyone with database or backup access can derive the
// key and read every message. Some rows are plain text anyway: system notices are
// written unencrypted, and if encryption throws, `encryptMessage` returns the plain
// text, which is then stored.
//
// The product copy says the same (GeneralChatHeader, ChannelSidebar and ChatPhilAside
// in src/features/team/internal/components/chat/), and chatCrypto.test.ts opens a
// stored message with nothing but the id and the public salt. A key the nonprofit
// holds is the fix: the key system in phase 1 of the local-first study
// (.claude/plans/local-first-data/design.md, section 8). Until then, do not change the
// derivation or the `ENC:` format: every stored message depends on both.
// ═══════════════════════════════════════════════════════════════════════════════

const ALGORITHM = 'AES-GCM';
const IV_LENGTH = 12; // 12 bytes for GCM
const KEY_CACHE = new Map();

/**
 * Derive the organization's chat key: PBKDF2 over the nonprofit id with the fixed salt,
 * giving a 256-bit AES key. There is no per-user, per-session or server-held secret in
 * it, so the same id gives the same key on any device and on any server.
 */
async function deriveOrgKey(nonprofitId) {
  if (KEY_CACHE.has(nonprofitId)) {
    return KEY_CACHE.get(nonprofitId);
  }

  const encoder = new TextEncoder();
  // The nonprofit id is the only key material. Every member has it, and so does Mind Light.
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(nonprofitId),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  // Fixed and public: it ships in the app bundle. Changing it strands every stored message.
  const salt = encoder.encode('mindlight-team-chat-v1');

  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: ALGORITHM, length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );

  KEY_CACHE.set(nonprofitId, key);
  return key;
}

/**
 * Encrypt a plaintext message.
 * Returns a base64 string containing IV + ciphertext.
 *
 * @param {string} plaintext - The message to encrypt
 * @param {string} nonprofitId - The org ID to derive the key from
 * @returns {Promise<string>} Base64 encoded encrypted payload
 */
export async function encryptMessage(plaintext, nonprofitId) {
  if (!plaintext || !nonprofitId) return plaintext;

  try {
    const key = await deriveOrgKey(nonprofitId);
    const encoder = new TextEncoder();
    const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
    const data = encoder.encode(plaintext);

    const encrypted = await crypto.subtle.encrypt({ name: ALGORITHM, iv }, key, data);

    // Combine IV + ciphertext into a single buffer
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(encrypted), iv.length);

    // Encode as base64 with a prefix marker so we know it's encrypted
    return 'ENC:' + btoa(String.fromCharCode(...combined));
  } catch (err) {
    console.error('Chat encryption failed, sending plaintext:', err);
    return plaintext;
  }
}

/**
 * Decrypt an encrypted message.
 * Handles both encrypted (ENC: prefixed) and plaintext messages gracefully.
 *
 * @param {string} ciphertext - The encrypted content or plaintext
 * @param {string} nonprofitId - The org ID to derive the key from
 * @returns {Promise<string>} Decrypted plaintext
 */
export async function decryptMessage(ciphertext, nonprofitId) {
  // If not encrypted, return as-is (backwards compatibility)
  if (!ciphertext || !ciphertext.startsWith('ENC:')) return ciphertext;

  try {
    const key = await deriveOrgKey(nonprofitId);
    const payload = ciphertext.slice(4); // Remove 'ENC:' prefix
    const combined = Uint8Array.from(atob(payload), (c) => c.charCodeAt(0));

    // Extract IV and ciphertext
    const iv = combined.slice(0, IV_LENGTH);
    const encrypted = combined.slice(IV_LENGTH);

    const decrypted = await crypto.subtle.decrypt({ name: ALGORITHM, iv }, key, encrypted);

    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  } catch (err) {
    console.error('Chat decryption failed:', err);
    return '[Encrypted message: unable to decrypt]';
  }
}

/**
 * Batch decrypt an array of messages.
 * Efficiently decrypts multiple messages sharing the same org key.
 *
 * @param {Array} messages - Array of message objects with `content` field
 * @param {string} nonprofitId - The org ID
 * @returns {Promise<Array>} Messages with decrypted content
 */
export async function decryptMessages(messages, nonprofitId) {
  if (!messages || messages.length === 0) return messages;

  return Promise.all(
    messages.map(async (msg) => ({
      ...msg,
      content: await decryptMessage(msg.content, nonprofitId),
      _encrypted: msg.content?.startsWith('ENC:') || false,
    })),
  );
}

/**
 * Check if a message is encrypted.
 * @param {string} content
 * @returns {boolean}
 */
export function isEncrypted(content) {
  return typeof content === 'string' && content.startsWith('ENC:');
}
