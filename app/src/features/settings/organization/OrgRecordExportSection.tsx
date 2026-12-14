import { useState, type CSSProperties } from 'react';
import { CheckCircle2, Download, ShieldAlert } from 'lucide-react';
import { orgDocumentsApi, type ExportOrganizationRecordResult } from '@api';
import { orgLocalDate } from '@lib/orgLocalDate';
import { useToast } from '@components/ui/Toast';
import { SurfaceState } from '@components/ui/SurfaceState';
import { SettingsCtaButton } from '../components/settingsUi';
import { SettingsGroup, SETTINGS_THEME as T } from '../shell';

export type OrgRecordExportSectionProps = {
  nonprofit?: Record<string, unknown> | null;
  canManage?: boolean;
};

const noteBoxStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.65rem',
  padding: '0.85rem 1rem',
  borderRadius: T.radiusField,
  border: `1px solid ${T.borderSubtle}`,
  background: T.field,
  color: T.muted,
  fontSize: '0.84rem',
  lineHeight: 1.5,
};

const receiptCardStyle: CSSProperties = {
  padding: '0.95rem 1.05rem',
  borderRadius: T.radiusField,
  border: `1px solid ${T.borderStrong}`,
  background: T.field,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.55rem',
  fontSize: '0.82rem',
  color: T.ink,
};

const countChipStyle: CSSProperties = {
  padding: '0.2rem 0.55rem',
  borderRadius: T.radiusPill,
  border: `1px solid ${T.borderSubtle}`,
  background: T.card,
  fontSize: '0.76rem',
};

export function buildOrgRecordExportFilename(
  nonprofit: Record<string, unknown> | null | undefined,
  exportedAt: string,
): string {
  const raw =
    typeof (nonprofit?.slug ?? nonprofit?.name) === 'string'
      ? String(nonprofit?.slug ?? nonprofit?.name)
          .trim()
          .toLowerCase()
      : '';
  const slug = raw.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'organization';
  const datePart = /^\d{4}-\d{2}-\d{2}/.test(exportedAt) ? exportedAt.slice(0, 10) : orgLocalDate();
  return `mindlight-org-record-${slug}-${datePart}.json`;
}

function triggerJsonDownload(serializedJson: string, filename: string): void {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return;
  const url = URL.createObjectURL(
    new Blob([serializedJson], { type: 'application/json;charset=utf-8' }),
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}

const formatDomainLabel = (key: string): string =>
  key.replace(/[_-]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());

export const OrgRecordExportSection = ({
  nonprofit,
  canManage = false,
}: OrgRecordExportSectionProps) => {
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    result: ExportOrganizationRecordResult;
    filename: string;
  } | null>(null);
  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id.trim() : '';

  const handleExport = async () => {
    if (!canManage || !nonprofitId || exporting) return;
    setExporting(true);
    setErrorMessage(null);
    const response = await orgDocumentsApi.exportOrganizationRecord(nonprofitId, {
      format: 'json',
    });
    setExporting(false);
    if (response.error || !response.data) {
      const msg =
        response.error?.message ||
        'Could not generate the portable organization record. Please retry.';
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }
    const filename = buildOrgRecordExportFilename(nonprofit, response.data.exportedAt);
    triggerJsonDownload(JSON.stringify(response.data.bundle, null, 2), filename);
    setReceipt({ result: response.data, filename });
    toast.success(`Exported ${filename} (SHA-256 ${response.data.sha256.slice(0, 12)}...).`);
  };

  return (
    <SettingsGroup
      title="Portable organization record export"
      description="Download a complete, integrity-verified portable copy of your organization's governed record with reconciled row counts and a SHA-256 verification digest."
    >
      <div
        data-testid="org-record-export-section"
        style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', padding: '1rem 0' }}
      >
        {!nonprofitId ? (
          <SurfaceState
            state="not-connected"
            source="an active organization workspace"
            connect={null}
            description="Open an active organization workspace before exporting its portable record."
          />
        ) : !canManage ? (
          <div role="note" data-testid="org-record-export-governance-note" style={noteBoxStyle}>
            <ShieldAlert
              size={16}
              aria-hidden
              style={{ color: T.ink, flexShrink: 0, marginTop: 2 }}
            />
            <span>
              Portable full-record export includes donor, grant, financial, program, and governance
              records and requires organization owner or administrator authority.
            </span>
          </div>
        ) : (
          <>
            <div
              style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}
            >
              <SettingsCtaButton
                variant="primary"
                size="compact"
                disabled={exporting}
                onClick={() => void handleExport()}
                icon={<Download size={14} aria-hidden />}
              >
                {exporting ? 'Exporting record...' : 'Export Organization Record (.json)'}
              </SettingsCtaButton>
              <span style={{ fontSize: '0.8rem', color: T.muted }}>
                Exports never consume organization Phil usage capacity.
              </span>
            </div>
            {exporting && (
              <SurfaceState
                state="loading"
                shape="lines"
                lines={3}
                label="Exporting portable organization record"
              />
            )}
            {!exporting && errorMessage && (
              <SurfaceState
                state="error"
                title="Could not export organization record"
                message={errorMessage}
                retry={() => void handleExport()}
                retryLabel="Retry export"
              />
            )}
            {!exporting && !errorMessage && !receipt && (
              <p style={{ margin: 0, fontSize: '0.81rem', color: T.muted, lineHeight: 1.5 }}>
                Ready to export reconciled tables, archive metadata, and a SHA-256 verification
                receipt for independent backup or platform migration.
              </p>
            )}
            {!exporting && receipt && (
              <div data-testid="org-record-export-receipt" style={receiptCardStyle}>
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}
                >
                  <CheckCircle2 size={15} aria-hidden style={{ color: T.gold, flexShrink: 0 }} />
                  <span>Export receipt: {receipt.filename}</span>
                </div>
                <div style={{ color: T.muted }}>
                  Exported at{' '}
                  <time dateTime={receipt.result.exportedAt}>{receipt.result.exportedAt}</time> (
                  {receipt.result.tablesExported} tables, {receipt.result.totalRows} total rows)
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {Object.entries(receipt.result.tableCounts).map(([domain, count]) => (
                    <span key={domain} style={countChipStyle}>
                      {formatDomainLabel(domain)}: <strong>{count}</strong>
                    </span>
                  ))}
                </div>
                <div style={{ wordBreak: 'break-all', fontSize: '0.77rem', color: T.muted }}>
                  SHA-256:{' '}
                  <code data-testid="org-record-export-sha256" style={{ color: T.ink }}>
                    {receipt.result.sha256}
                  </code>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </SettingsGroup>
  );
};
