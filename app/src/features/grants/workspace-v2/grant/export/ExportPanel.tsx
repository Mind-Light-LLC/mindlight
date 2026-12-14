import React, { useCallback, useMemo, useState } from 'react';
import {
  buildGrantApplicationCanonicalDocument,
  downloadExportBlob,
  renderCanonicalDocumentDocx,
} from '@lib/export/canonicalDocx';
import { PacketPreviewSheet } from '@lib/export/PacketPreviewSheet';
import type { LetterheadSource } from '@lib/export/reportStandards';
import { GRANT_WORKSPACE_TOKENS as T } from '../../grantWorkspaceTokens';
import RequiredDocsChecklist from './RequiredDocsChecklist';
import { GrantReportExportButton, type GrantRecordLike } from '@features/funder-report';
import ApprovedSubmissionGate from './ApprovedSubmissionGate';
import AwardToBooksSection from './AwardToBooksSection';
import SubmissionRecord from './SubmissionRecord';
import { useExportAwardState } from './useExportAwardState';
import {
  exportButtonStyle,
  exportEyebrowStyle,
  exportHeaderRowStyle,
  exportPanelStyle,
  exportRowStyle,
  exportSecondaryButtonStyle,
  invokeAndDownloadTypesetPacket,
  type TypesetPacketReceipt,
} from './exportPanelStyles';
import {
  buildAnswersSpreadsheet,
  buildNarrativePdf,
  buildSubmissionPackage,
  EXPORT_EXT,
  type ExportInput,
} from './exportPipeline';

export interface ExportPanelProps {
  applicationId: string;
  nonprofitId?: string | null;
  title?: string;
  questionAnswers?: unknown;
  nofoParsedQuestions?: unknown;
  documentChecklist?: unknown;
  grantId?: string | null;
  grant?: GrantRecordLike | null;
  organizationName?: string;
  nonprofit?: (LetterheadSource & { id?: string; name?: string; logo_url?: string | null }) | null;
}

const ExportPanel: React.FC<ExportPanelProps> = ({
  applicationId,
  nonprofitId = null,
  title = 'Grant application',
  questionAnswers = null,
  nofoParsedQuestions = null,
  documentChecklist = null,
  grantId,
  grant = null,
  organizationName = 'Organization',
  nonprofit = null,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [portalStatus, setPortalStatus] = useState({ ready: false, submitted: false });
  const [typesetReceipt, setTypesetReceipt] = useState<TypesetPacketReceipt | null>(null);

  const { effectiveGrantId, effectiveGrant, handleAwardRecorded } = useExportAwardState({
    applicationId,
    nonprofitId,
    title,
    grantId,
    grant,
  });

  const handleStatusChange = useCallback((next: { ready: boolean; submitted: boolean }) => {
    setPortalStatus((prev) =>
      prev.ready === next.ready && prev.submitted === next.submitted ? prev : next,
    );
  }, []);

  const isAttested = portalStatus.ready || portalStatus.submitted;
  const input: ExportInput = { title, questionAnswers, nofoParsedQuestions, documentChecklist };
  const safeName =
    title
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'grant-application';

  const canonicalPacket = useMemo(
    () =>
      buildGrantApplicationCanonicalDocument({
        title,
        organizationName,
        nonprofit,
        questionAnswers,
        nofoParsedQuestions,
        documentChecklist,
        attested: isAttested,
        zeroFingerprint: true,
      }),
    [
      title,
      organizationName,
      nonprofit,
      questionAnswers,
      nofoParsedQuestions,
      documentChecklist,
      isAttested,
    ],
  );

  const buildStyledNarrativeDocx = () =>
    renderCanonicalDocumentDocx(canonicalPacket.document, {
      pageSize: canonicalPacket.letterhead.standards.pageSize,
      zeroFingerprint: true,
    });

  const run = async (kind: string, build: () => Promise<Blob> | Blob, ext: string) => {
    setBusy(kind);
    setError(null);
    try {
      downloadExportBlob(await build(), `${safeName}.${ext}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the export.');
    } finally {
      setBusy(null);
    }
  };

  const runTypesetPacketPdf = async () => {
    setBusy('typeset-pdf');
    setError(null);
    setTypesetReceipt(null);
    const out = await invokeAndDownloadTypesetPacket({
      nonprofitId,
      safeName,
      document: canonicalPacket.document,
      pageSize: canonicalPacket.letterhead.standards.pageSize,
      documentChecklist,
    });
    if (out.errorMessage) setError(out.errorMessage);
    if (out.receipt) setTypesetReceipt(out.receipt);
    setBusy(null);
  };

  const funderPortalLabel = portalStatus.submitted
    ? 'Submitted recorded'
    : portalStatus.ready
      ? 'Approved & locked'
      : 'Awaiting approval';

  const summaryRows: ReadonlyArray<readonly [string, string, string]> = [
    [
      'Funder portal',
      `${title} · Paste each answer and upload the budget and required attachments`,
      funderPortalLabel,
    ],
    ['PDF package', 'Full application, budget, and attachments in one file', 'Ready to export'],
    ['Word export', 'Editable narrative for final formatting', 'Ready to export'],
    [
      'After submission',
      'Phil files the package in Memory and files, opens the pending award on Finances, and sets the decision date on the calendar.',
      '',
    ],
  ];

  const exportActions: ReadonlyArray<
    [string, string, React.CSSProperties, () => Promise<Blob> | Blob, string]
  > = [
    [
      'xlsx',
      'Spreadsheet (.xlsx)',
      exportButtonStyle,
      () => buildAnswersSpreadsheet(input),
      EXPORT_EXT.xlsx,
    ],
    ['docx', 'Narrative (.docx)', exportButtonStyle, buildStyledNarrativeDocx, EXPORT_EXT.docx],
    ['pdf', 'Narrative (.pdf)', exportButtonStyle, () => buildNarrativePdf(input), EXPORT_EXT.pdf],
    [
      'package-docx',
      'Submission package',
      exportSecondaryButtonStyle,
      () => buildSubmissionPackage(input, 'docx'),
      EXPORT_EXT.docx,
    ],
  ];

  return (
    <section
      aria-label="Attachments and export"
      data-application-id={applicationId}
      style={exportPanelStyle}
    >
      <div style={exportHeaderRowStyle}>
        <span style={exportEyebrowStyle}>Submit and Export</span>
        <span style={{ fontSize: 12, color: T.muted }}>
          nothing leaves until the approvals are in
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
        <h3 style={{ color: T.ink, fontSize: '0.95rem', fontWeight: 700, margin: 0 }}>
          Attachments and export
        </h3>
        <p style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
          Export what you have written so far. These files reflect your saved answers exactly; an
          empty application still produces a valid file.
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {summaryRows.map(([label, desc, status]) => (
          <div key={label} style={exportRowStyle}>
            <span style={{ fontWeight: 700, color: T.ink }}>{label}</span>
            <span style={{ color: T.muted }}>{desc}</span>
            <span style={{ fontSize: 12, color: T.gold, fontWeight: 600 }}>{status}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {exportActions.map(([key, label, style, build, ext]) => (
          <button
            key={key}
            type="button"
            style={style}
            disabled={busy !== null}
            onClick={() => void run(key, build, ext)}
          >
            {busy === key ? 'Building...' : label}
          </button>
        ))}
        <button
          type="button"
          data-testid="zero-fingerprint-pdf-packet-btn"
          style={exportButtonStyle}
          disabled={busy !== null}
          onClick={() => void runTypesetPacketPdf()}
        >
          {busy === 'typeset-pdf' ? 'Typesetting...' : 'Branded packet (.pdf)'}
        </button>
        <button
          type="button"
          data-testid="toggle-print-preview-btn"
          style={exportSecondaryButtonStyle}
          onClick={() => setShowPreview((prev) => !prev)}
        >
          {showPreview ? 'Hide print preview' : 'Print preview'}
        </button>
        {effectiveGrantId && nonprofitId && (
          <GrantReportExportButton
            nonprofitId={nonprofitId}
            grantId={effectiveGrantId}
            grant={effectiveGrant}
            organizationName={organizationName}
            nonprofit={nonprofit}
            style={exportSecondaryButtonStyle}
          />
        )}
      </div>

      {typesetReceipt && (
        <p
          data-testid="typeset-packet-receipt"
          style={{ color: T.muted, fontSize: '0.76rem', margin: 0 }}
        >
          Zero-fingerprint PDF packet exported ({typesetReceipt.pageCount}{' '}
          {typesetReceipt.pageCount === 1 ? 'page' : 'pages'}, SHA-256{' '}
          {typesetReceipt.sha256.slice(0, 12)})
        </p>
      )}

      {showPreview && (
        <PacketPreviewSheet
          title={title}
          subtitle="Grant Application Narrative"
          letterhead={canonicalPacket.letterhead}
          blockedLabels={canonicalPacket.blockedLabels}
          sections={canonicalPacket.previewSections}
          attested={isAttested}
          zeroFingerprint
          onDownloadDocx={() => run('docx', buildStyledNarrativeDocx, EXPORT_EXT.docx)}
        />
      )}

      {error && (
        <p role="alert" style={{ color: T.gold, fontSize: '0.78rem', margin: 0 }}>
          {error}
        </p>
      )}

      <ApprovedSubmissionGate
        applicationId={applicationId}
        effectiveGrantId={effectiveGrantId}
        nonprofitId={nonprofitId}
        title={title}
        onStatusChange={handleStatusChange}
      />

      <SubmissionRecord
        applicationId={applicationId}
        nonprofitId={nonprofitId}
        questionAnswers={questionAnswers}
        onSubmitted={() => setPortalStatus((prev) => ({ ...prev, submitted: true }))}
      />

      <AwardToBooksSection
        applicationId={applicationId}
        nonprofitId={nonprofitId}
        title={title}
        onAwardRecorded={handleAwardRecorded}
      />

      <RequiredDocsChecklist documentChecklist={documentChecklist} />
    </section>
  );
};

export default ExportPanel;
