import { useMemo, useState } from 'react';
import type { jsPDF } from 'jspdf';
import { Download, FileCheck2, FileText } from 'lucide-react';
import { Button } from '@components/ui/Button';
import {
  DOCUMENT_PAPER,
  letterheadFrom,
  signatureLine,
  type Letterhead,
  type LetterheadSource,
} from './reportStandards';
import type { LetterheadLogo } from './pdfHelpers';
import {
  PACKET_NOT_RECORDED,
  buildPacketPdf,
  computePacketVerificationHash,
  defaultPacketFilename,
  resolvePacketAccentHex,
  type PacketPreviewMetadata,
  type PacketPreviewRow,
  type PacketPreviewSection,
} from './packetPdfBuilder';
import { PACKET_PREVIEW_STYLES, buildPacketPaperStyles } from './canonicalDocx/previewStyles';
import { PacketPreviewSections } from './canonicalDocx/PreviewSheetSections';

export {
  buildPacketPdf,
  computePacketVerificationHash,
  type PacketPreviewMetadata,
  type PacketPreviewRow,
  type PacketPreviewSection,
};

export interface PacketPreviewSheetProps {
  title: string;
  subtitle?: string | null;
  metadata?: readonly PacketPreviewMetadata[];
  /** Blocking gaps displayed before numeric tables ("Not recorded: ..."). */
  blockedLabels?: readonly string[];
  sections: readonly PacketPreviewSection[];
  letterhead?: Letterhead;
  letterheadSource?: LetterheadSource | null;
  /** Optional pre-loaded raster logo for jsPDF embedding. */
  logo?: LetterheadLogo | null;
  /** When true, suppresses the automatic DRAFT watermark on preview and PDF. */
  attested?: boolean;
  /** Moves gaps outside the white sheet and omits software seals when true. */
  zeroFingerprint?: boolean;
  /** Download filename (defaults to a slug derived from org and title). */
  filename?: string;
  /** Optional custom jsPDF builder; defaults to the built-in US-Letter WYSIWYG builder. */
  buildPdf?: (verificationHash: string) => jsPDF;
  /** Optional callback to build and download the editable Word (.docx) twin. */
  onDownloadDocx?: () => void | Promise<void>;
  /** Optional callback fired after `doc.save()` runs. */
  onDownloaded?: (info: { filename: string; sha256: string }) => void;
}

export function PacketPreviewSheet({
  title,
  subtitle,
  metadata = [],
  blockedLabels = [],
  sections,
  letterhead: letterheadProp,
  letterheadSource,
  logo = null,
  attested = false,
  zeroFingerprint = false,
  filename,
  buildPdf,
  onDownloadDocx,
  onDownloaded,
}: PacketPreviewSheetProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);

  const letterhead = useMemo(
    () => letterheadProp ?? letterheadFrom(letterheadSource),
    [letterheadProp, letterheadSource],
  );
  const accentHex = resolvePacketAccentHex(letterhead);
  const showDraft = !attested && letterhead.standards.footer.draftWatermark;
  const pageSize = letterhead.standards.pageSize;
  const isLetter = pageSize === 'letter';
  const paperStyles = useMemo(
    () => buildPacketPaperStyles(accentHex, isLetter),
    [accentHex, isLetter],
  );

  const sha256 = useMemo(
    () =>
      computePacketVerificationHash(letterhead, title, subtitle, metadata, blockedLabels, sections),
    [letterhead, title, subtitle, metadata, blockedLabels, sections],
  );

  const resolvedFilename = filename ?? defaultPacketFilename(letterhead.displayName, title);
  const signatures = [
    signatureLine('Prepared by', letterhead.standards.preparer),
    signatureLine('Reviewed by', letterhead.standards.reviewer),
    signatureLine('Signed by', letterhead.standards.signer),
  ].filter((line): line is string => Boolean(line));
  const initial = letterhead.displayName.trim().charAt(0).toUpperCase() || 'O';

  const handleDownload = () => {
    setDownloading(true);
    try {
      const doc = buildPdf
        ? buildPdf(sha256)
        : buildPacketPdf({
            letterhead,
            title,
            subtitle,
            metadata,
            blockedLabels: zeroFingerprint ? [] : blockedLabels,
            sections,
            logo,
            attested,
            sha256,
          });
      doc.save(resolvedFilename);
      onDownloaded?.({ filename: resolvedFilename, sha256 });
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadDocx = async () => {
    if (!onDownloadDocx) return;
    setDownloadingDocx(true);
    try {
      await onDownloadDocx();
    } finally {
      setDownloadingDocx(false);
    }
  };

  const showFooter =
    !zeroFingerprint ||
    letterhead.footerLines.length > 0 ||
    letterhead.standards.footer.pageNumbers;

  return (
    <section
      aria-label={`${title} document preview`}
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <div style={PACKET_PREVIEW_STYLES.toolbar}>
        <div style={PACKET_PREVIEW_STYLES.statusLine}>
          <FileCheck2 size={15} aria-hidden="true" />
          <span>{isLetter ? 'US Letter (8.5 x 11 in)' : 'A4 (210 x 297 mm)'}</span>
          <span>·</span>
          <span>{showDraft ? 'Draft watermark active' : 'Attested final'}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {onDownloadDocx && (
            <Button
              variant="secondary"
              onClick={() => void handleDownloadDocx()}
              disabled={downloading || downloadingDocx}
              icon={<FileText size={15} aria-hidden="true" />}
            >
              {downloadingDocx ? 'Preparing Word...' : 'Download Word (.docx)'}
            </Button>
          )}
          <Button
            variant="primary"
            onClick={handleDownload}
            disabled={downloading || downloadingDocx}
            icon={<Download size={15} aria-hidden="true" />}
          >
            {downloading ? 'Preparing PDF...' : 'Download PDF'}
          </Button>
        </div>
      </div>

      {zeroFingerprint && blockedLabels.length > 0 && (
        <div
          role="note"
          data-testid="workspace-readiness-banner"
          style={PACKET_PREVIEW_STYLES.readinessBanner}
        >
          <div style={{ fontWeight: 700, color: 'var(--ml-color-warning)' }}>
            Workspace readiness check: {blockedLabels.length}{' '}
            {blockedLabels.length === 1 ? 'item is' : 'items are'} not yet recorded
          </div>
          <div style={{ color: 'var(--ml-color-text-muted)', fontSize: '0.74rem' }}>
            Shown only in your workspace, never printed as a warning banner on the correspondence
            sheet.
          </div>
          {blockedLabels.map((label) => (
            <div key={label} style={{ fontSize: '0.75rem' }}>
              {PACKET_NOT_RECORDED}: {label}
            </div>
          ))}
        </div>
      )}

      <article
        style={paperStyles.paper}
        data-testid="packet-preview-sheet"
        data-page-size={pageSize}
      >
        <header style={paperStyles.header}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', minWidth: 0 }}>
            {letterhead.logoUrl ? (
              <img
                src={letterhead.logoUrl}
                alt={`${letterhead.displayName} logo`}
                width={42}
                height={42}
                style={{ width: 42, height: 42, objectFit: 'contain', flex: 'none' }}
              />
            ) : (
              <div aria-hidden="true" style={paperStyles.monogram}>
                {initial}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: DOCUMENT_PAPER.ink }}>
                {letterhead.displayName}
              </div>
              <div
                data-testid="packet-issuer-identity"
                style={{ fontSize: '0.72rem', color: DOCUMENT_PAPER.caption }}
              >
                {[letterhead.addressLine, letterhead.ein ? `EIN ${letterhead.ein}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              {(letterhead.phone || letterhead.website) && (
                <div style={{ fontSize: '0.72rem', color: DOCUMENT_PAPER.caption }}>
                  {[letterhead.phone, letterhead.website].filter(Boolean).join(' · ')}
                </div>
              )}
              <h2 style={paperStyles.title}>{title}</h2>
              {subtitle && (
                <div style={{ fontSize: '0.8rem', color: DOCUMENT_PAPER.caption }}>{subtitle}</div>
              )}
            </div>
          </div>
          {showDraft && (
            <div data-testid="packet-draft-watermark" style={PACKET_PREVIEW_STYLES.draftBadge}>
              DRAFT
            </div>
          )}
        </header>

        {metadata.length > 0 && (
          <div style={PACKET_PREVIEW_STYLES.metaBar}>
            {metadata.map((item) => (
              <span key={`${item.label}-${item.value}`}>
                <strong style={{ color: DOCUMENT_PAPER.ink }}>{item.label}:</strong> {item.value}
              </span>
            ))}
          </div>
        )}

        {!zeroFingerprint && blockedLabels.length > 0 && (
          <div role="note" data-testid="packet-gap-callout" style={PACKET_PREVIEW_STYLES.gapBox}>
            <div style={{ fontWeight: 700, color: DOCUMENT_PAPER.warning, marginBottom: 4 }}>
              This report has figures it cannot support
            </div>
            {blockedLabels.map((label) => (
              <div key={label} style={{ color: DOCUMENT_PAPER.ink }}>
                {PACKET_NOT_RECORDED}: {label}
              </div>
            ))}
          </div>
        )}

        <PacketPreviewSections sections={sections} headingStyle={paperStyles.sectionHeading} />

        {signatures.length > 0 && (
          <div style={PACKET_PREVIEW_STYLES.signaturesGrid}>
            {signatures.map((line) => (
              <div key={line} style={PACKET_PREVIEW_STYLES.signatureItem}>
                {line}
              </div>
            ))}
          </div>
        )}

        {showFooter && (
          <footer data-testid="packet-verification-footer" style={PACKET_PREVIEW_STYLES.footer}>
            {letterhead.footerLines.length > 0 && <div>{letterhead.footerLines.join(' · ')}</div>}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              {zeroFingerprint ? (
                <span>{letterhead.displayName}</span>
              ) : (
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                  Verified by Mind Light · SHA-256 {sha256.slice(0, 16)}
                </span>
              )}
              {letterhead.standards.footer.pageNumbers && <span>Page 1 of 1</span>}
            </div>
          </footer>
        )}
      </article>
    </section>
  );
}
