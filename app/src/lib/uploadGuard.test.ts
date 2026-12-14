/**
 * Upload validation. This is the client half of a defence-in-depth pair (the
 * bucket and the edge functions are the other half), and its most important job
 * is refusing active content: an SVG or HTML file served back from a public
 * bucket is stored XSS against everyone who views it.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  ALLOWED_DOC_TYPES,
  ALLOWED_IMAGE_TYPES,
  BLOCKED_UPLOAD_TYPES,
  MAX_FILE_SIZE,
  MAX_RAW_IMAGE_SIZE,
  MAX_WORKSPACE_FILE_SIZE,
  formatFileSize,
  validateDocumentFile,
  validateFile,
  validateImageFile,
} from './uploadGuard';

/** Build a File of a given MIME type and byte size without allocating it. */
function fileOf(type: string, size = 1024, name = 'f'): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

/**
 * The receipt door (DR-007), as the calling hook hands it in. The guard runs
 * outside React and has no door of its own, so every receipt it leaves is
 * observable here as a call on this object, and a call without it is silence.
 */
let toasts: Array<{ message: string; type: string }>;
const toast = {
  error: (message: string) => toasts.push({ message, type: 'error' }),
  info: (message: string) => toasts.push({ message, type: 'info' }),
};

beforeEach(() => {
  toasts = [];
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('constants', () => {
  it('keeps the general cap at 10MB, pre-compression image cap at 50MB, and workspace cap at 250MB', () => {
    expect(MAX_FILE_SIZE).toBe(10 * 1024 * 1024);
    expect(MAX_RAW_IMAGE_SIZE).toBe(50 * 1024 * 1024);
    expect(MAX_WORKSPACE_FILE_SIZE).toBe(250 * 1024 * 1024);
    expect(MAX_RAW_IMAGE_SIZE).toBeGreaterThan(MAX_FILE_SIZE);
    expect(MAX_WORKSPACE_FILE_SIZE).toBeGreaterThan(MAX_RAW_IMAGE_SIZE);
  });

  it('never lists SVG as an allowed image - it is a stored-XSS vector', () => {
    expect(ALLOWED_IMAGE_TYPES).not.toContain('image/svg+xml');
    expect(BLOCKED_UPLOAD_TYPES).toContain('image/svg+xml');
  });

  it('includes plain text, markdown, rtf, tsv, slides, and office formats in ALLOWED_DOC_TYPES', () => {
    for (const type of [
      'text/plain',
      'text/markdown',
      'application/rtf',
      'text/tab-separated-values',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ]) {
      expect(ALLOWED_DOC_TYPES, `${type} missing from ALLOWED_DOC_TYPES`).toContain(type);
    }
  });

  it('blocks every active-content type that could execute when served back', () => {
    for (const type of ['image/svg+xml', 'text/html', 'application/xhtml+xml', 'application/xml']) {
      expect(BLOCKED_UPLOAD_TYPES, `${type} not blocked`).toContain(type);
    }
  });

  it('has no overlap between the allow lists and the block list', () => {
    for (const allowed of [...ALLOWED_IMAGE_TYPES, ...ALLOWED_DOC_TYPES]) {
      expect(BLOCKED_UPLOAD_TYPES, `${allowed} is both allowed and blocked`).not.toContain(allowed);
    }
  });
});

describe('validateFile - size', () => {
  it('accepts a file at exactly the cap and rejects one byte over', () => {
    expect(validateFile(fileOf('image/png', MAX_FILE_SIZE), {}).valid).toBe(true);
    expect(validateFile(fileOf('image/png', MAX_FILE_SIZE + 1), {}).valid).toBe(false);
  });

  it('honours a caller-supplied maxSize including the 50MB workspace cap', () => {
    const packet = fileOf('application/pdf', 40 * 1024 * 1024, 'audit-packet.pdf');
    expect(validateFile(packet, { maxSize: MAX_FILE_SIZE }).valid).toBe(false);
    expect(validateFile(packet, { maxSize: MAX_WORKSPACE_FILE_SIZE }).valid).toBe(true);
  });

  it('explains the limit in the rejection reason so the user can act on it', () => {
    const result = validateFile(fileOf('image/png', MAX_FILE_SIZE * 2), {});
    expect(result.reason).toMatch(/too large/i);
    expect(result.reason).toMatch(/10\.0 MB/);
  });

  it('rejects a missing file rather than treating it as valid', () => {
    expect(validateFile(null, {}).valid).toBe(false);
    expect(validateFile(undefined, {}).valid).toBe(false);
  });

  it('checks size BEFORE type, so an oversized blocked file still reports the size', () => {
    const result = validateFile(fileOf('image/svg+xml', MAX_FILE_SIZE + 1), {});
    expect(result.reason).toMatch(/too large/i);
  });
});

describe('validateFile - blocked active content', () => {
  it('rejects every blocked type even when the caller allows ALL types', () => {
    for (const type of BLOCKED_UPLOAD_TYPES) {
      const result = validateFile(fileOf(type), { allowedTypes: null });
      expect(result.valid, `${type} was accepted under allow-all`).toBe(false);
      expect(result.reason).toMatch(/security reasons/i);
    }
  });

  it('rejects a blocked type regardless of MIME casing', () => {
    expect(validateFile(fileOf('IMAGE/SVG+XML'), {}).valid).toBe(false);
    expect(validateFile(fileOf('Text/Html'), {}).valid).toBe(false);
  });

  it('rejects a blocked type even if a careless caller allow-lists it', () => {
    const result = validateFile(fileOf('image/svg+xml'), {
      allowedTypes: ['image/svg+xml'],
    });
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/security reasons/i);
  });

  it('rejects a blocked type carrying a MIME parameter (charset, boundary)', () => {
    for (const type of ['image/svg+xml; charset=utf-8', 'text/html;charset=UTF-8']) {
      expect(validateFile(fileOf(type), {}).valid, `${type} slipped through`).toBe(false);
    }
  });

  it('rejects blocked extensions (.svg, .html, .xhtml, .xml, .exe, .php) even when MIME is empty or octet-stream', () => {
    for (const ext of ['.svg', '.html', '.xhtml', '.xml', '.exe', '.php']) {
      for (const mime of ['', 'application/octet-stream']) {
        const allowAllResult = validateFile(fileOf(mime, 1024, `payload${ext}`), {
          allowedTypes: null,
        });
        expect(allowAllResult.valid, `payload${ext} (${mime || 'empty'}) slipped through`).toBe(
          false,
        );
        expect(allowAllResult.reason).toMatch(/security reasons/i);

        const docResult = validateDocumentFile(fileOf(mime, 1024, `payload${ext}`), {});
        expect(docResult.valid).toBe(false);
        expect(docResult.reason).toMatch(/security reasons/i);
      }
    }
  });

  it('still rejects unknown extensionless empty-MIME files when an allow list is supplied', () => {
    expect(validateImageFile(fileOf('', 1024, 'unknown'), {}).valid).toBe(false);
    expect(validateDocumentFile(fileOf('', 1024, 'unknown'), {}).valid).toBe(false);
  });
});

describe('validateFile - allow lists and extension fallback', () => {
  it('accepts every declared image type through validateImageFile', () => {
    for (const type of ALLOWED_IMAGE_TYPES) {
      expect(validateImageFile(fileOf(type), {}).valid, type).toBe(true);
    }
  });

  it('accepts every declared document type through validateDocumentFile', () => {
    for (const type of ALLOWED_DOC_TYPES) {
      expect(validateDocumentFile(fileOf(type), {}).valid, type).toBe(true);
    }
  });

  it('accepts .csv, .tsv, .txt, .md, .docx, .xlsx, and .pdf via extension fallback when file.type is empty or octet-stream', () => {
    for (const ext of ['.csv', '.tsv', '.txt', '.md', '.docx', '.xlsx', '.pdf']) {
      expect(
        validateDocumentFile(fileOf('', 1024, `board-packet${ext}`), {}).valid,
        `empty MIME for ${ext}`,
      ).toBe(true);
      expect(
        validateDocumentFile(fileOf('application/octet-stream', 1024, `board-packet${ext}`), {})
          .valid,
        `octet-stream MIME for ${ext}`,
      ).toBe(true);
    }
  });

  it('does not allow document extension fallback to bypass an image-only allow list', () => {
    expect(validateImageFile(fileOf('', 1024, 'bylaws.pdf'), {}).valid).toBe(false);
    expect(
      validateImageFile(fileOf('application/octet-stream', 1024, 'donors.csv'), {}).valid,
    ).toBe(false);
  });

  it('rejects a document masquerading as an image upload and vice versa', () => {
    expect(validateImageFile(fileOf('application/pdf'), {}).valid).toBe(false);
    expect(validateDocumentFile(fileOf('image/png', 1024, 'fake.pdf'), {}).valid).toBe(false);
  });

  it('accepts an allow-listed type regardless of MIME casing', () => {
    expect(validateImageFile(fileOf('IMAGE/PNG'), {}).valid).toBe(true);
  });

  it('accepts an allow-listed type carrying a charset parameter', () => {
    expect(validateDocumentFile(fileOf('text/csv; charset=utf-8'), {}).valid).toBe(true);
  });

  it('rejects an executable even when it is small and named innocently', () => {
    expect(validateFile(fileOf('application/x-msdownload', 10, 'invoice.pdf'), {}).valid).toBe(
      false,
    );
  });

  it('allows anything not blocked when no allow list is given', () => {
    expect(
      validateFile(fileOf('application/zip', 1024, 'bundle.zip'), { allowedTypes: null }).valid,
    ).toBe(true);
  });
});

describe('validateFile - user feedback', () => {
  it("leaves an error receipt through the caller's door on rejection", () => {
    validateFile(fileOf('image/png', MAX_FILE_SIZE + 1), { toast });
    expect(toasts).toHaveLength(1);
    expect(toasts[0].type).toBe('error');
    expect(toasts[0].message).toMatch(/too large/i);
  });

  it('stays silent on rejection when no door is handed in', () => {
    validateFile(fileOf('image/png', MAX_FILE_SIZE + 1));
    expect(toasts).toHaveLength(0);
  });

  it('accepts multi-megabyte high-res images up to MAX_RAW_IMAGE_SIZE without firing a size warning toast', () => {
    const threeMb = validateImageFile(fileOf('image/png', 3 * 1024 * 1024), { toast });
    const twentyMb = validateImageFile(fileOf('image/jpeg', 20 * 1024 * 1024), { toast });
    expect(threeMb.valid).toBe(true);
    expect(twentyMb.valid).toBe(true);
    expect(toasts).toHaveLength(0);

    const overRawCap = validateImageFile(fileOf('image/png', MAX_RAW_IMAGE_SIZE + 1), { toast });
    expect(overRawCap.valid).toBe(false);
    expect(toasts).toHaveLength(1);
    expect(toasts[0].type).toBe('error');
  });

  it('accepts raster image extensions (.png, .jpg, .jpeg, .webp, .gif) when file.type is empty or octet-stream', () => {
    for (const ext of ['.png', '.jpg', '.jpeg', '.webp', '.gif']) {
      expect(validateImageFile(fileOf('', 1024, `logo${ext}`), {}).valid, ext).toBe(true);
      expect(
        validateImageFile(fileOf('application/octet-stream', 1024, `logo${ext}`), {}).valid,
        ext,
      ).toBe(true);
    }
  });

  it('has no door of its own: nothing reaches window when none is handed in', () => {
    const dispatch = vi.spyOn(window, 'dispatchEvent');
    validateFile(fileOf('image/svg+xml'));
    validateImageFile(fileOf('image/png', 3 * 1024 * 1024));
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('formatFileSize', () => {
  it('formats each magnitude with one decimal place', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(512)).toBe('512.0 B');
    expect(formatFileSize(1024)).toBe('1.0 KB');
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB');
    expect(formatFileSize(10 * 1024 * 1024)).toBe('10.0 MB');
    expect(formatFileSize(1024 ** 3)).toBe('1.0 GB');
  });

  it('never renders NaN or undefined for edge inputs', () => {
    for (const bytes of [0, 1, 1023, 1025]) {
      expect(formatFileSize(bytes)).not.toMatch(/NaN|undefined/);
    }
  });
});
