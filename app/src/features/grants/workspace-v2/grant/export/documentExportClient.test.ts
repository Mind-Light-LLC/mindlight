import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, documentExportApi } from '@api';
import { buildGrantApplicationCanonicalDocument } from '@lib/export/canonicalDocx';

describe('documentExportApi (@api wrapper for document-export)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('converts CanonicalDocxDocument blocks (kind) into CanonicalDocumentV1 blocks (type) with zeroFingerprint', () => {
    const built = buildGrantApplicationCanonicalDocument({
      title: 'Community Food Access Proposal',
      organizationName: 'San Lorenzo Family Help Center',
      questionAnswers: { mission: { content: 'Serving 4,820 Alameda households.' } },
      zeroFingerprint: true,
    });
    const payload = documentExportApi.toDocumentExportPayloadFromDocx(built.document);

    expect(payload.schemaVersion).toBe(1);
    expect(payload.meta.zeroFingerprint).toBe(true);
    expect(payload.issuer.displayName).toBe('San Lorenzo Family Help Center');
    expect(payload.blocks.map((b) => b.type)).toEqual(['cover', 'section_heading', 'paragraph']);
    expect(JSON.stringify(payload)).not.toMatch(/mind\s*light/i);
  });

  it('invokes document-export edge function cleanly and fails closed on checked errors or missing scope', async () => {
    const missingScope = await documentExportApi.exportTypesetPdfDocument({
      document: {
        schemaVersion: 1,
        archetype: 'full_grant_proposal',
        issuer: { displayName: 'San Lorenzo Family Help Center' },
        meta: { title: 'Test Packet', zeroFingerprint: true },
        blocks: [{ type: 'paragraph', runs: [{ text: 'Hello' }] }],
      },
    });
    expect(missingScope.data).toBeNull();
    expect(missingScope.error?.message).toContain('Either nonprofitId or principalId is required');

    const pdfBytes = '%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n';
    const invokeSpy = vi.spyOn(api, 'invoke').mockResolvedValueOnce({
      data: {
        ok: true,
        pdfBase64: btoa(pdfBytes),
        pageCount: 3,
        primaryPageCount: 2,
        attachmentPageCount: 1,
        contentSha256: 'a'.repeat(64),
        warnings: ['Margin normalized'],
      },
      error: null,
    });

    const okRes = await documentExportApi.exportTypesetPdfDocument({
      nonprofitId: 'np-live-1',
      document: {
        schemaVersion: 1,
        archetype: 'full_grant_proposal',
        issuer: { displayName: 'San Lorenzo Family Help Center' },
        meta: { title: 'Test Packet', zeroFingerprint: true },
        blocks: [{ type: 'paragraph', runs: [{ text: 'Hello' }] }],
      },
    });
    expect(invokeSpy).toHaveBeenCalledWith(
      'document-export',
      expect.objectContaining({ nonprofitId: 'np-live-1' }),
    );
    expect(okRes.error).toBeNull();
    expect(okRes.data?.pageCount).toBe(3);
    expect(okRes.data?.pdfBlob.type).toBe('application/pdf');
    expect(okRes.data?.warnings).toEqual(['Margin normalized']);

    vi.spyOn(api, 'invoke').mockResolvedValueOnce({
      data: null,
      error: new Error('row-level security policy violation for table nonprofits'),
    });
    const leakRes = await documentExportApi.exportTypesetPdfDocument({
      principalId: 'prin-fnd-1',
      document: {
        schemaVersion: 1,
        archetype: 'full_grant_proposal',
        issuer: { displayName: 'San Lorenzo Family Help Center' },
        meta: { title: 'Test Packet', zeroFingerprint: true },
        blocks: [{ type: 'paragraph', runs: [{ text: 'Hello' }] }],
      },
    });
    expect(leakRes.data).toBeNull();
    expect(leakRes.error?.message).toBe('Could not render typeset PDF packet right now.');
  });
});
