import api from '@api/client';
import { safeExternalHref } from '@lib/url/safeExternalHref';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * STORAGE DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * All file upload operations for Supabase Storage.
 * Extracted from dashboardApi to enforce single-responsibility.
 */

type UploadOptions = { contentType?: string; maxSize?: number };

const NONPROFIT_ASSETS_BUCKET = 'nonprofit-assets';
const PUBLIC_URL_MARKER = `/storage/v1/object/public/${NONPROFIT_ASSETS_BUCKET}/`;
const SIGNED_URL_TTL_SECONDS = 60 * 60;

/**
 * Extract the object path from a stored nonprofit-assets URL.
 *
 * The bucket is private (see migration 20260705181500), but rows created while
 * it was public persist full public-form URLs (chat file_metadata,
 * workspace_files.public_url, nonprofits.compliance_*_url, grant
 * proposal_url). Those URLs still encode the object path, so readers resolve
 * them to short-lived signed URLs at render time instead of migrating data.
 * Returns null for anything that is not a nonprofit-assets URL.
 */
export function nonprofitAssetPathFromUrl(urlOrPath: string): string | null {
  const safeUrl = safeExternalHref(urlOrPath);
  if (!safeUrl) return null;
  const markerIndex = safeUrl.indexOf(PUBLIC_URL_MARKER);
  if (markerIndex === -1) return null;
  const rawPath = safeUrl.slice(markerIndex + PUBLIC_URL_MARKER.length).split(/[?#]/)[0];
  if (!rawPath) return null;
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

type SanitizedAssetRef = { safeValue: string; signablePath: string | null };

function hasAsciiControlOrBackslash(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 31 || code === 92 || code === 127) return true;
  }
  return false;
}

function sanitizeAssetUrlOrPath(urlOrPath: string | null | undefined): SanitizedAssetRef | null {
  if (typeof urlOrPath !== 'string') return null;
  const trimmed = urlOrPath.trim();
  if (!trimmed || hasAsciiControlOrBackslash(trimmed)) return null;
  if (trimmed.startsWith('//')) return null;

  const external = safeExternalHref(trimmed);
  if (external) {
    return { safeValue: external, signablePath: nonprofitAssetPathFromUrl(external) };
  }

  // Reject any non-http(s) scheme (javascript:, data:, vbscript:, file:, blob:, mailto:, etc.).
  if (trimmed.includes(':')) return null;

  if (trimmed.startsWith('/')) {
    return { safeValue: trimmed, signablePath: null };
  }

  const cleanPath = trimmed.split(/[?#]/)[0];
  const segments = cleanPath.split('/');
  if (segments.some((seg) => !seg || seg === '.' || seg === '..')) return null;
  return { safeValue: trimmed, signablePath: cleanPath };
}

/**
 * Resolve a stored nonprofit-assets URL (or raw object path) to a signed URL
 * the current session can fetch. RLS scopes signing to org members, so a
 * non-member gets the original safe string back (which the private bucket rejects).
 * Dangerous schemes (javascript:, data:, vbscript:, file:, blob:) resolve to null.
 */
export async function resolveNonprofitAssetUrl(urlOrPath: string | null): Promise<string | null> {
  const sanitized = sanitizeAssetUrlOrPath(urlOrPath);
  if (!sanitized) return null;
  if (!sanitized.signablePath) return sanitized.safeValue;
  try {
    const { data, error } = await api.supabase.storage
      .from(NONPROFIT_ASSETS_BUCKET)
      .createSignedUrl(sanitized.signablePath, SIGNED_URL_TTL_SECONDS);
    const signed = !error ? safeExternalHref(data?.signedUrl) : undefined;
    return signed ?? sanitized.safeValue;
  } catch {
    return sanitized.safeValue;
  }
}

/**
 * Batch variant of {@link resolveNonprofitAssetUrl}: one signing round-trip
 * for a list view. Order and length mirror the input; dangerous schemes map to
 * null while valid non-bucket URLs keep their safe value.
 */
export async function resolveNonprofitAssetUrls(
  urls: Array<string | null>,
): Promise<Array<string | null>> {
  const sanitized = urls.map((url) => sanitizeAssetUrlOrPath(url));
  const toSign = [
    ...new Set(
      sanitized.map((entry) => entry?.signablePath).filter((p): p is string => Boolean(p)),
    ),
  ];
  if (toSign.length === 0) return sanitized.map((entry) => entry?.safeValue ?? null);

  try {
    const { data, error } = await api.supabase.storage
      .from(NONPROFIT_ASSETS_BUCKET)
      .createSignedUrls(toSign, SIGNED_URL_TTL_SECONDS);
    if (error || !data) return sanitized.map((entry) => entry?.safeValue ?? null);

    const signedByPath = new Map<string, string>();
    for (const entry of data) {
      const validSigned = !entry.error ? safeExternalHref(entry.signedUrl) : undefined;
      if (validSigned && entry.path) signedByPath.set(entry.path, validSigned);
    }
    return sanitized.map((entry) => {
      if (!entry) return null;
      if (!entry.signablePath) return entry.safeValue;
      return signedByPath.get(entry.signablePath) ?? entry.safeValue;
    });
  } catch {
    return sanitized.map((entry) => entry?.safeValue ?? null);
  }
}

/** The private Phil chat-attachment bucket (migration 20260715120000). */
const PHIL_ATTACHMENTS_BUCKET = 'phil-attachments';
const PHIL_ATTACHMENT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
export const PHIL_ATTACHMENT_DOC_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain',
  'text/markdown',
];
const LEGACY_BINARY_OFFICE_TYPES = new Set(['application/msword', 'application/vnd.ms-excel']);
export const LEGACY_BINARY_OFFICE_MESSAGE =
  'Legacy .doc and .xls files cannot be read directly. Save the file as .docx, .xlsx, .pdf, or .csv and attach it again.';
export const PHIL_ATTACHMENT_MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export const PHIL_ATTACHMENT_MAX_PDF_BYTES = 25 * 1024 * 1024;

const EXT_TO_MEDIA_TYPE: Readonly<Record<string, string>> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  txt: 'text/plain',
  md: 'text/markdown',
  markdown: 'text/markdown',
};

const MEDIA_TYPE_TO_EXT: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-excel': 'xls',
  'text/csv': 'csv',
  'text/plain': 'txt',
  'text/markdown': 'md',
};

function resolvePhilAttachmentMediaType(file: File): string {
  const rawType = file.type.trim().toLowerCase();
  if (rawType === 'text/x-markdown') return 'text/markdown';
  if (rawType === 'application/csv') return 'text/csv';
  if (rawType && rawType !== 'application/octet-stream') return rawType;
  const dot = file.name.lastIndexOf('.');
  const ext =
    dot >= 0
      ? file.name
          .slice(dot + 1)
          .trim()
          .toLowerCase()
      : '';
  return EXT_TO_MEDIA_TYPE[ext] ?? rawType;
}

/** A reference the client relays to the phil Edge after uploading a File. */
export interface PhilAttachmentRef {
  kind: 'image' | 'document';
  mediaType: string;
  storagePath: string;
  fileName?: string;
}

export type PhilAttachmentFileValidation =
  | { ok: true; kind: 'image' | 'document'; mediaType: string; maxSize: number }
  | { ok: false; message: string };

export type PhilAttachmentUploadResult =
  { ok: true; ref: PhilAttachmentRef } | { ok: false; message: string };

export function validatePhilAttachmentFile(file: File): PhilAttachmentFileValidation {
  const mediaType = resolvePhilAttachmentMediaType(file);
  if (LEGACY_BINARY_OFFICE_TYPES.has(mediaType)) {
    return {
      ok: false,
      message: LEGACY_BINARY_OFFICE_MESSAGE,
    };
  }
  const kind = PHIL_ATTACHMENT_IMAGE_TYPES.includes(mediaType)
    ? 'image'
    : PHIL_ATTACHMENT_DOC_TYPES.includes(mediaType)
      ? 'document'
      : null;
  if (kind === null) {
    return {
      ok: false,
      message:
        'Phil can read JPEG, PNG, GIF, WebP, PDF, Word (.docx), Excel (.xlsx), CSV, TXT, and Markdown files.',
    };
  }
  const maxSize =
    kind === 'image' ? PHIL_ATTACHMENT_MAX_IMAGE_BYTES : PHIL_ATTACHMENT_MAX_PDF_BYTES;
  if (file.size > maxSize) {
    const limitMb = Math.round(maxSize / (1024 * 1024));
    return {
      ok: false,
      message: `${kind === 'image' ? 'Images' : 'Documents'} must be ${limitMb}MB or smaller.`,
    };
  }
  return { ok: true, kind, mediaType, maxSize };
}

/**
 * Upload a Phil chat attachment (image or document) to the private phil-attachments
 * bucket at `<nonprofitId>/<userId>/<uuid>.<ext>` (the RLS-scoped path the Edge
 * cross-user guard checks). Returns a typed failure instead of silently dropping
 * an unsupported file or failed upload.
 *
 * `skipImageRecompress` is set so the model reads the ORIGINAL bytes: the default
 * upload path recompresses images to webp, which would desync the `media_type`
 * the Edge sends the provider from the stored object.
 */
export async function uploadPhilAttachment(
  file: File,
  nonprofitId: string,
  userId: string,
): Promise<PhilAttachmentUploadResult> {
  const validation = validatePhilAttachmentFile(file);
  if ('message' in validation) return { ok: false, message: validation.message };
  if (!nonprofitId.trim() || !userId.trim()) {
    return { ok: false, message: 'A signed-in workspace is required to attach a file.' };
  }
  const { kind, mediaType, maxSize } = validation;
  const ext = MEDIA_TYPE_TO_EXT[mediaType] ?? (mediaType.split('/')[1] || 'bin');
  const storagePath = `${nonprofitId}/${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await api.upload(PHIL_ATTACHMENTS_BUCKET, storagePath, file, {
    skipImageRecompress: true,
    contentType: mediaType,
    maxSize,
  });
  if (error) return { ok: false, message: 'Phil could not securely upload this attachment.' };
  const cleanName = file.name.trim().slice(0, 180);
  return {
    ok: true,
    ref: {
      kind,
      mediaType,
      storagePath,
      ...(cleanName ? { fileName: cleanName } : {}),
    },
  };
}

export async function removePhilAttachment(storagePath: string): Promise<void> {
  const { error } = await api.supabase.storage.from(PHIL_ATTACHMENTS_BUCKET).remove([storagePath]);
  if (error) throw new Error(error.message);
}

export const storageApi = {
  /** Upload a nonprofit asset (logo, cover image, program photo, etc.). */
  uploadAsset: (path, file, options?: UploadOptions) =>
    api.upload('nonprofit-assets', path, file, options),

  /** Upload a user avatar. */
  uploadAvatar: (fileName, file) => api.upload('avatars', fileName, file),

  /** Generic upload to any bucket. */
  upload: (bucket, path, file, options?: UploadOptions) => api.upload(bucket, path, file, options),

  /** Upload a Phil chat attachment (image/PDF) and return the relay reference. */
  uploadPhilAttachment,
  /** Best-effort cleanup for a transient Phil chat attachment. */
  removePhilAttachment,
};

export default storageApi;
