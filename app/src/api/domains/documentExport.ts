/**
 * `@api` domain client for the governed `document-export` Edge Function.
 *
 * Bridges client `CanonicalDocxDocument` payloads to the `CanonicalDocumentV1`
 * wire contract accepted by `supabase/functions/document-export` and
 * `MindlightDocumentTypesetter`, enforces checked `{ data, error }` handling,
 * and decodes the returned typeset PDF binary into a downloadable `Blob`.
 *
 * Zero `any`, zero em dashes.
 */
import type { CanonicalDocxBlock, CanonicalDocxDocument } from '@lib/export/canonicalDocx';
import type { ApiResponse } from '../apiClientTypes';
import { api } from '../client';
import { looksLikeRawLeak } from '../client/invokeHelpers';

export const ALLOWED_DOCUMENT_EXPORT_BUCKETS = [
  'nonprofit-assets',
  'org-exports',
  'grants',
  'content_artifacts',
  'phil-attachments',
  'nonprofit-logos',
  'nonprofit-public-media',
] as const;

export type DocumentExportAllowedBucket = (typeof ALLOWED_DOCUMENT_EXPORT_BUCKETS)[number];

export type DocumentExportBlockType =
  | 'cover'
  | 'letter_salutation'
  | 'section_heading'
  | 'paragraph'
  | 'key_value_grid'
  | 'accounting_table'
  | 'signature_certification'
  | 'footnote_list';

export interface DocumentExportBlock {
  readonly type: DocumentExportBlockType;
  readonly [key: string]: unknown;
}

export interface DocumentExportIssuer {
  readonly legalName?: string | null;
  readonly displayName?: string | null;
  readonly ein?: string | null;
  readonly addressLine?: string | null;
  readonly phone?: string | null;
  readonly email?: string | null;
  readonly website?: string | null;
}

export interface DocumentExportMeta {
  readonly title: string;
  readonly subtitle?: string | null;
  readonly documentDate?: string | null;
  readonly pageSize?: 'letter' | 'a4' | 'A4' | 'Letter';
  readonly zeroFingerprint?: boolean;
  readonly draft?: boolean;
  readonly pageNumbers?: boolean;
}

export interface DocumentExportCanonicalDocumentV1 {
  readonly schemaVersion: 1;
  readonly archetype: string;
  readonly issuer: DocumentExportIssuer;
  readonly recipient?: Readonly<Record<string, unknown>> | null;
  readonly meta: DocumentExportMeta;
  readonly styleProfile?: Readonly<Record<string, unknown>> | null;
  readonly blocks: readonly DocumentExportBlock[];
}

export type DocumentExportAttachmentInput =
  | { readonly label: string; readonly pdfBase64: string }
  | { readonly label: string; readonly bucket: DocumentExportAllowedBucket; readonly path: string };

export interface InvokeDocumentExportInput {
  readonly nonprofitId?: string | null;
  readonly principalId?: string | null;
  readonly document: DocumentExportCanonicalDocumentV1;
  readonly attachments?: readonly DocumentExportAttachmentInput[];
}

export interface DocumentExportPdfResult {
  readonly pdfBase64: string;
  readonly pdfBlob: Blob;
  readonly pageCount: number;
  readonly primaryPageCount: number;
  readonly attachmentPageCount: number;
  readonly contentSha256: string;
  readonly warnings: readonly string[];
}

const ALLOWED_BUCKET_SET: ReadonlySet<string> = new Set<string>(ALLOWED_DOCUMENT_EXPORT_BUCKETS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function toSafeExportError(raw: unknown, fallback: string): Error {
  const message =
    raw instanceof Error
      ? raw.message
      : isRecord(raw) && typeof raw.message === 'string'
        ? raw.message
        : isRecord(raw) && typeof raw.error === 'string'
          ? raw.error
          : '';
  const trimmed = message.trim();
  if (!trimmed || looksLikeRawLeak(trimmed)) {
    return new Error(fallback);
  }
  return new Error(trimmed);
}

function mapDocxBlockToTypesetterBlock(
  block: CanonicalDocxBlock,
  preparedBy: string,
): DocumentExportBlock {
  switch (block.kind) {
    case 'cover':
      return {
        type: 'cover',
        eyebrow: block.eyebrow ?? null,
        title: block.title,
        subtitle: block.subtitle ?? null,
        preparedFor: block.preparedFor ?? null,
        preparedBy,
        dateLabel: block.preparedDate ?? null,
        pageBreakAfter: false,
      };
    case 'letter_salutation':
      return {
        type: 'letter_salutation',
        date: block.dateLine,
        recipientLines: block.recipientLines,
        subject: block.subjectLine ?? null,
        salutation: block.salutation,
      };
    case 'section_heading':
      return {
        type: 'section_heading',
        level: block.level,
        title: block.title,
        number: block.numberLabel ?? null,
      };
    case 'paragraph':
      return { type: 'paragraph', align: block.align ?? 'left', runs: block.runs };
    case 'key_value_grid':
      return { type: 'key_value_grid', columns: block.columns ?? 2, items: block.items };
    case 'accounting_table':
      return {
        type: 'accounting_table',
        title: block.caption ?? null,
        columnWidthRatios: block.columnWidthRatios,
        columns: block.columns,
        rows: block.rows,
      };
    case 'signature_certification':
      return {
        type: 'signature_certification',
        title: block.heading ?? null,
        attestationText: block.certificationText,
        signers: block.signers,
      };
    default:
      return {
        type: 'footnote_list',
        title: block.heading ?? null,
        items: block.items,
      };
  }
}

export function toDocumentExportPayloadFromDocx(
  doc: CanonicalDocxDocument,
  options?: { readonly pageSize?: 'letter' | 'a4' | 'A4' | 'Letter' },
): DocumentExportCanonicalDocumentV1 {
  const preparedBy = doc.issuer.legalName || doc.issuer.displayName;
  const blocks = doc.blocks.map((b) => mapDocxBlockToTypesetterBlock(b, preparedBy));
  return {
    schemaVersion: 1,
    archetype: doc.archetype,
    issuer: {
      displayName: doc.issuer.displayName,
      legalName: doc.issuer.legalName ?? null,
      ein: doc.issuer.ein ?? null,
      addressLine: doc.issuer.addressLine ?? null,
      phone: doc.issuer.phone ?? null,
      website: doc.issuer.website ?? null,
    },
    recipient: doc.recipient ? { ...doc.recipient } : null,
    meta: {
      title: doc.meta.title,
      subtitle: doc.meta.subtitle ?? null,
      documentDate: doc.meta.preparedDate,
      pageSize: options?.pageSize ?? 'letter',
      zeroFingerprint: doc.meta.zeroFingerprint,
      draft: doc.meta.draftWatermark,
      pageNumbers: true,
    },
    blocks:
      blocks.length > 0
        ? blocks
        : [{ type: 'paragraph', align: 'left', runs: [{ text: 'Not recorded.', italic: true }] }],
  };
}

export function extractChecklistStoragePdfAttachments(
  checklistRaw: unknown,
): DocumentExportAttachmentInput[] {
  if (!Array.isArray(checklistRaw)) return [];
  const attachments: DocumentExportAttachmentInput[] = [];
  for (const item of checklistRaw) {
    if (!isRecord(item)) continue;
    const label =
      (typeof item.document_name === 'string' && item.document_name.trim()) ||
      (typeof item.label === 'string' && item.label.trim()) ||
      (typeof item.name === 'string' && item.name.trim()) ||
      'Attachment';
    const bucket = typeof item.bucket === 'string' ? item.bucket.trim() : '';
    const path =
      typeof item.storage_path === 'string'
        ? item.storage_path.trim()
        : typeof item.path === 'string'
          ? item.path.trim()
          : '';
    const mime = typeof item.mime_type === 'string' ? item.mime_type.trim().toLowerCase() : '';
    const looksLikePdf = mime === 'application/pdf' || path.toLowerCase().endsWith('.pdf');
    if (ALLOWED_BUCKET_SET.has(bucket) && path.length > 0 && looksLikePdf) {
      attachments.push({
        label,
        bucket: bucket as DocumentExportAllowedBucket,
        path,
      });
    }
  }
  return attachments;
}

export function decodePdfBase64ToBlob(rawBase64: string): Blob {
  const cleaned = rawBase64
    .trim()
    .replace(/^data:application\/pdf;base64,/i, '')
    .replace(/\s+/g, '');
  if (!cleaned || !/^[A-Za-z0-9+/=]+$/.test(cleaned)) {
    throw new Error('Typesetter returned invalid PDF binary data.');
  }
  const binary = atob(cleaned);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'application/pdf' });
}

export async function exportTypesetPdfDocument(
  input: InvokeDocumentExportInput,
): Promise<ApiResponse<DocumentExportPdfResult>> {
  const nonprofitId = input.nonprofitId?.trim() || '';
  const principalId = input.principalId?.trim() || '';
  if (!nonprofitId && !principalId) {
    return {
      data: null,
      error: new Error('Either nonprofitId or principalId is required for document export.'),
    };
  }

  const fallbackMsg = 'Could not render typeset PDF packet right now.';
  const { data, error } = await api.invoke('document-export', {
    ...(nonprofitId ? { nonprofitId } : {}),
    ...(principalId ? { principalId } : {}),
    document: input.document,
    attachments: input.attachments ?? [],
  });

  if (error) {
    return { data: null, error: toSafeExportError(error, fallbackMsg) };
  }
  if (!isRecord(data) || data.ok !== true) {
    return { data: null, error: toSafeExportError(data, fallbackMsg) };
  }

  const pdfBase64 = typeof data.pdfBase64 === 'string' ? data.pdfBase64.trim() : '';
  const pageCount =
    typeof data.pageCount === 'number' && Number.isInteger(data.pageCount) && data.pageCount >= 1
      ? data.pageCount
      : 0;
  const contentSha256 = typeof data.contentSha256 === 'string' ? data.contentSha256.trim() : '';

  if (!pdfBase64 || pageCount < 1 || !contentSha256) {
    return { data: null, error: new Error('Typesetter response was incomplete.') };
  }

  try {
    const pdfBlob = decodePdfBase64ToBlob(pdfBase64);
    const primaryPageCount =
      typeof data.primaryPageCount === 'number' && data.primaryPageCount >= 1
        ? data.primaryPageCount
        : pageCount;
    const attachmentPageCount =
      typeof data.attachmentPageCount === 'number' && data.attachmentPageCount >= 0
        ? data.attachmentPageCount
        : Math.max(0, pageCount - primaryPageCount);
    const warnings = Array.isArray(data.warnings)
      ? data.warnings.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
      : [];

    return {
      data: {
        pdfBase64,
        pdfBlob,
        pageCount,
        primaryPageCount,
        attachmentPageCount,
        contentSha256,
        warnings,
      },
      error: null,
    };
  } catch (err) {
    return { data: null, error: toSafeExportError(err, fallbackMsg) };
  }
}

export const documentExportApi = {
  exportTypesetPdfDocument,
  toDocumentExportPayloadFromDocx,
  extractChecklistStoragePdfAttachments,
  decodePdfBase64ToBlob,
};
