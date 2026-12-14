import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../client';
import {
  decodePdfBase64ToBlob,
  documentExportApi,
  exportTypesetPdfDocument,
  extractChecklistStoragePdfAttachments,
  toDocumentExportPayloadFromDocx,
} from './documentExport';
import { buildGrantApplicationCanonicalDocument } from '@lib/export/canonicalDocx';

describe('documentExport (@api domain)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maps CanonicalDocxDocument blocks to CanonicalDocumentV1 blocks with zeroFingerprint', () => {
    const built = buildGrantApplicationCanonicalDocument({
      title: 'FY27 Pantry Expansion Proposal',
      organizationName: 'San Lorenzo Family Help Center',
      questionAnswers: { impact: { content: 'Serving 4,820 households annually.' } },
      zeroFingerprint: true,
    });
    const doc = toDocumentExportPayloadFromDocx(built.document, { pageSize: 'letter' });

    expect(doc.schemaVersion).toBe(1);
    expect(doc.meta.zeroFingerprint).toBe(true);
    expect(doc.meta.pageSize).toBe('letter');
    expect(doc.blocks.map((b) => b.type)).toEqual(['cover', 'section_heading', 'paragraph']);
  });

  it('extracts only permitted Storage PDF attachments from checklist rows', () => {
    const attachments = extractChecklistStoragePdfAttachments([
      { document_name: 'Pending IRS letter', status: 'pending', required: true },
      {
        document_name: 'Audited Financials',
        bucket: 'nonprofit-assets',
        storage_path: 'org1/audit-2026.pdf',
        mime_type: 'application/pdf',
      },
      {
        document_name: 'Disallowed Bucket',
        bucket: 'untrusted-bucket',
        storage_path: 'org1/secret.pdf',
      },
    ]);

    expect(attachments).toEqual([
      {
        label: 'Audited Financials',
        bucket: 'nonprofit-assets',
        path: 'org1/audit-2026.pdf',
      },
    ]);
  });

  it('decodes PDF base64 to application/pdf Blob and rejects invalid base64', () => {
    const raw = btoa('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n');
    const blob = decodePdfBase64ToBlob(`data:application/pdf;base64,${raw}`);
    expect(blob.type).toBe('application/pdf');
    expect(blob.size).toBeGreaterThan(10);
    expect(() => decodePdfBase64ToBlob('***not-base64***')).toThrow(/invalid PDF binary/i);
  });

  it('invokes document-export via api.invoke and fails closed on errors or missing scope', async () => {
    const doc = {
      schemaVersion: 1 as const,
      archetype: 'full_grant_proposal',
      issuer: { displayName: 'San Lorenzo Family Help Center' },
      meta: { title: 'Grant Packet', zeroFingerprint: true },
      blocks: [{ type: 'paragraph' as const, runs: [{ text: 'Narrative' }] }],
    };

    const noScope = await exportTypesetPdfDocument({ document: doc });
    expect(noScope.data).toBeNull();
    expect(noScope.error?.message).toContain('Either nonprofitId or principalId is required');

    const invokeSpy = vi.spyOn(api, 'invoke').mockResolvedValueOnce({
      data: {
        ok: true,
        pdfBase64: btoa('%PDF-1.7\n%%EOF\n'),
        pageCount: 2,
        primaryPageCount: 2,
        attachmentPageCount: 0,
        contentSha256: 'b'.repeat(64),
        warnings: [],
      },
      error: null,
    });

    const ok = await documentExportApi.exportTypesetPdfDocument({
      nonprofitId: 'np-1',
      document: doc,
    });
    expect(invokeSpy).toHaveBeenCalledWith(
      'document-export',
      expect.objectContaining({ nonprofitId: 'np-1' }),
    );
    expect(ok.error).toBeNull();
    expect(ok.data?.pageCount).toBe(2);

    vi.spyOn(api, 'invoke').mockResolvedValueOnce({
      data: { ok: false, error: 'Document typesetter service is not configured.' },
      error: null,
    });
    const failed = await exportTypesetPdfDocument({ principalId: 'prin-1', document: doc });
    expect(failed.data).toBeNull();
    expect(failed.error?.message).toBe('Document typesetter service is not configured.');
  });
});
