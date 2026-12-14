import { describe, expect, it, vi } from 'vitest';
import { validateCanonicalDocument } from '@lib/documentAst';
import { DOCUMENT_PAPER, letterheadFrom } from './reportStandards';
import {
  buildPacketPdf,
  compilePacketCanonicalDocument,
  computePacketVerificationHash,
  defaultPacketFilename,
  resolvePacketAccentHex,
  type PacketPreviewSection,
} from './packetPdfBuilder';

const SAMPLE_SECTIONS: readonly PacketPreviewSection[] = [
  {
    id: 'financials',
    heading: 'Cash & Reserves',
    rows: [
      { label: 'Operating cash', value: '$185,400' },
      { label: 'Endowment balance', value: null, note: 'Awaiting custodian statement.' },
    ],
  },
];

describe('packetPdfBuilder', () => {
  it('derives deterministic verification hash, safe filename, and accent hex', () => {
    const lh = letterheadFrom({ name: 'Oak Street Community Services', theme_color: '#1f4e3d' });
    expect(resolvePacketAccentHex(lh)).toBe('#1f4e3d');
    expect(defaultPacketFilename(lh.displayName, 'Q4 Board Packet')).toBe(
      'Oak_Street_Community_Services_Q4_Board_Packet.pdf',
    );

    const h1 = computePacketVerificationHash(lh, 'Q4 Board Packet', null, [], [], []);
    const h2 = computePacketVerificationHash(lh, 'Q4 Board Packet', null, [], [], []);
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
  });

  it('defaults to clean ink accent (#14110b) instead of Mind Light gold when zeroFingerprint is true and no org theme_color exists', () => {
    const lh = letterheadFrom({ name: 'Oak Street Community Services' });
    expect(resolvePacketAccentHex(lh, false)).toBe(DOCUMENT_PAPER.fallbackAccent);
    expect(resolvePacketAccentHex(lh, true)).toBe(DOCUMENT_PAPER.ink);
  });

  it('retains warning box and SHA-256 seal when zeroFingerprint is omitted', () => {
    const lh = letterheadFrom({ name: 'Oak Street Community Services', ein: '94-1234567' });
    const sha256 = computePacketVerificationHash(
      lh,
      'Q4 Board Packet',
      null,
      [],
      ['Endowment balance'],
      SAMPLE_SECTIONS,
    );
    const doc = buildPacketPdf({
      letterhead: lh,
      title: 'Q4 Board Packet',
      blockedLabels: ['Endowment balance'],
      sections: SAMPLE_SECTIONS,
      sha256,
    });
    const rawPdf = new TextDecoder('latin1').decode(doc.output('arraybuffer'));
    expect(rawPdf).toContain('This report has figures it cannot support');
    expect(rawPdf).toContain('Verified by Mind Light');
  });

  it('emits zero red error boxes and zero Mind Light metadata when zeroFingerprint is true, keeping blockedLabels on workspaceDiagnostics', () => {
    const lh = letterheadFrom({ name: 'Oak Street Community Services', ein: '94-1234567' });
    const opts = {
      letterhead: lh,
      title: 'Q4 Board Packet',
      blockedLabels: ['Endowment balance'],
      sections: SAMPLE_SECTIONS,
      zeroFingerprint: true,
      preparedDate: '2026-10-20',
    };

    const ast = compilePacketCanonicalDocument(opts);
    expect(validateCanonicalDocument(ast).ok).toBe(true);
    expect(ast.workspaceDiagnostics.blockedLabels).toEqual(['Endowment balance']);

    const doc = buildPacketPdf(opts);
    const setFillSpy = vi.spyOn(doc, 'setFillColor');
    expect(setFillSpy).not.toHaveBeenCalledWith(253, 246, 246);

    const rawPdf = new TextDecoder('latin1').decode(doc.output('arraybuffer'));
    expect(rawPdf).toContain('Not recorded');
    expect(rawPdf).not.toContain('This report has figures it cannot support');
    expect(rawPdf).not.toContain('Verified by Mind Light');
    expect(rawPdf).not.toContain('SHA-256');
  });
});
