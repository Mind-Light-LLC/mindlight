/**
 * ===========================================================================
 * UPLOAD GUARD - Frontend File Validation & User Feedback
 * ===========================================================================
 *
 * Centralized file validation for all upload points in the UI.
 * This runs BEFORE the file is sent to api.upload(), providing
 * immediate user feedback via toast notifications.
 *
 * Cost Defense Layer:
 *   - Enforces max file size (10MB default, 50MB workspace library)
 *   - Warns users about large images
 *   - Validates file types with safe extension fallback for empty MIME types
 *   - Strictly blocks active-content MIME types and extensions
 *
 * THE RECEIPT IS THE CALLER'S DOOR (DR-007). This module runs outside React, so
 * it cannot call `useToast()`; the hook or component that owns the file input
 * hands its door in as `toast`, the way `executePhilUiAction` takes one. No
 * door means no receipt, which is what the old `toast: false` claimed and did
 * not deliver: the large-image notice fired through a raw `show-toast` dispatch
 * regardless, so an API-layer caller doing its own messaging still surfaced a
 * second toast. There is deliberately no module-level fallback door.
 */
import type { ToastApi } from '@components/ui/Toast';

/** Max file size in bytes (10MB) - default for uncompressed uploads. */
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

/** Pre-compression ceiling (50MB) for raster images compressed client-side before upload. */
export const MAX_RAW_IMAGE_SIZE = 50 * 1024 * 1024;

/** Workspace library uploads (Files drawer, Memory upload, massive PDFs, slides, spreadsheets, photos). */
export const MAX_WORKSPACE_FILE_SIZE = 250 * 1024 * 1024;

/**
 * Allowed image MIME types. SVG is intentionally excluded: it can carry inline
 * script and is a stored-XSS vector when served from a public bucket. Use a
 * raster format (or rasterize server-side) for logos.
 */
export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
];

/**
 * Active-content MIME types that are never safe to store and serve, regardless
 * of the upload surface. Rejected even when a caller allows "all" types.
 */
export const BLOCKED_UPLOAD_TYPES = [
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'application/xml',
  'text/xml',
  'application/x-msdownload',
  'application/x-httpd-php',
];

/** Active-content file extensions rejected even when browser MIME is empty or generic. */
const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  '.svg',
  '.html',
  '.htm',
  '.xhtml',
  '.xml',
  '.exe',
  '.php',
]);

/** Allowed document MIME types */
export const ALLOWED_DOC_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.oasis.opendocument.text',
  'text/csv',
  'text/tab-separated-values',
  'text/plain',
  'text/markdown',
  'application/rtf',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.oasis.opendocument.spreadsheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.oasis.opendocument.presentation',
];

/**
 * Safe extension-to-MIME fallback used ONLY when browsers report an empty
 * `file.type` (`""`) or generic `'application/octet-stream'`.
 */
const EXTENSION_MIME_FALLBACK: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.odt': 'application/vnd.oasis.opendocument.text',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ods': 'application/vnd.oasis.opendocument.spreadsheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.odp': 'application/vnd.oasis.opendocument.presentation',
  '.csv': 'text/csv',
  '.tsv': 'text/tab-separated-values',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.rtf': 'application/rtf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
};

/**
 * Reduce a MIME type to its bare essence for comparison: lowercased, with any
 * parameters after the first `;` dropped and surrounding whitespace removed.
 * `"image/SVG+XML; charset=utf-8"` becomes `"image/svg+xml"`.
 */
const normalizeMimeType = (type: string | null | undefined): string =>
  (type ?? '').split(';')[0].trim().toLowerCase();

const extractLowerExtension = (fileName: string | null | undefined): string => {
  const trimmed = (fileName ?? '').trim().toLowerCase();
  const dotIdx = trimmed.lastIndexOf('.');
  return dotIdx >= 0 ? trimmed.slice(dotIdx) : '';
};

/**
 * Format bytes to a human-readable string.
 */
export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
};

/** The two receipts a guard can leave: a refusal, and the large-image notice. */
export type UploadReceiptDoor = Pick<ToastApi, 'error' | 'info'>;

interface ValidateFileOptions {
  maxSize?: number;
  allowedTypes?: string[] | null;
  /**
   * The caller's receipt door. Omit it to stay silent, for a caller that
   * reports `reason` in its own control (an inline error, an alert dialog).
   */
  toast?: UploadReceiptDoor | null;
}

interface ValidateFileResult {
  valid: boolean;
  reason: string | null;
}

/**
 * Validate a file before upload.
 * Returns { valid: true } or { valid: false, reason: string }.
 */
export const validateFile = (
  file: File | null | undefined,
  options: ValidateFileOptions = {},
): ValidateFileResult => {
  const {
    maxSize = MAX_FILE_SIZE,
    allowedTypes = null, // null = allow all
    toast = null,
  } = options;

  if (!file) {
    toast?.error('No file selected.');
    return { valid: false, reason: 'No file selected.' };
  }

  // Check file size
  if (file.size > maxSize) {
    const msg = `File is too large (${formatFileSize(file.size)}). Maximum allowed size is ${formatFileSize(maxSize)}.`;
    toast?.error(msg);
    return { valid: false, reason: msg };
  }

  const mimeEssence = normalizeMimeType(file.type);
  const ext = extractLowerExtension(file.name);

  // Always reject active-content MIME types and extensions, even when allowedTypes is null.
  if (mimeEssence && BLOCKED_UPLOAD_TYPES.includes(mimeEssence)) {
    const msg = `File type "${file.type}" is not allowed for security reasons.`;
    toast?.error(msg);
    return { valid: false, reason: msg };
  }

  if (ext && BLOCKED_UPLOAD_EXTENSIONS.has(ext)) {
    const msg = `File extension "${ext}" is not allowed for security reasons.`;
    toast?.error(msg);
    return { valid: false, reason: msg };
  }

  // Check file type against allow list (with extension fallback when browser reports empty or octet-stream MIME)
  if (allowedTypes) {
    const normalizedAllowed = allowedTypes.map(normalizeMimeType);
    const fallbackMime =
      mimeEssence === '' || mimeEssence === 'application/octet-stream'
        ? EXTENSION_MIME_FALLBACK[ext]
        : undefined;
    const isAllowed =
      normalizedAllowed.includes(mimeEssence) ||
      (fallbackMime !== undefined && normalizedAllowed.includes(fallbackMime));

    if (!isAllowed) {
      const msg = `File type "${file.type || 'unknown'}" is not supported. Please upload a valid file.`;
      toast?.error(msg);
      return { valid: false, reason: msg };
    }
  }

  return { valid: true, reason: null };
};

/**
 * Validate an image file specifically.
 * Defaults to MAX_RAW_IMAGE_SIZE (50MB) so high-resolution photos and brand-kit
 * logos pass pre-upload validation and get compressed automatically on the first try.
 */
export const validateImageFile = (
  file: File | null | undefined,
  options: ValidateFileOptions = {},
): ValidateFileResult => {
  return validateFile(file, {
    maxSize: MAX_RAW_IMAGE_SIZE,
    allowedTypes: ALLOWED_IMAGE_TYPES,
    ...options,
  });
};

/**
 * Validate a document file specifically.
 */
export const validateDocumentFile = (
  file: File | null | undefined,
  options: ValidateFileOptions = {},
): ValidateFileResult => {
  return validateFile(file, {
    allowedTypes: [...ALLOWED_DOC_TYPES],
    ...options,
  });
};
