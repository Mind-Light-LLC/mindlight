import { useState } from 'react';
import { Database } from 'lucide-react';
import useReportData from '@hooks/useReportData';
import { exportDonationsCSV } from '@lib/export/csvExports';
import { SettingsCtaButton } from '../components/settingsUi';
import { SettingsGroup, SETTINGS_THEME as T } from '../shell';

/**
 * The one export that stays in Settings: a complete copy of the organization's
 * records for its own backup. It is about the organization, not a report, so it
 * sits with the standards rather than with the workspaces that own reports.
 * Same JSON and CSV shapes the Export & reports archive card produced; that
 * card retires with its panel.
 */
export type DataArchiveGroupProps = {
  nonprofit?: Record<string, unknown> | null;
};

function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const DataArchiveGroup = ({ nonprofit }: DataArchiveGroupProps) => {
  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : undefined;
  const { data, loading } = useReportData(nonprofitId);
  const [last, setLast] = useState<string | null>(null);
  const orgName = String(nonprofit?.name || 'Org').replace(/\s+/g, '_');
  const donations = (data?.donations ?? []) as unknown[];
  const ready = Boolean(data) && !loading;

  const downloadJson = () => {
    const archive = {
      nonprofit,
      donations,
      grants: data?.grants ?? [],
      team: data?.team ?? [],
      exportedAt: new Date().toISOString(),
    };
    download(
      new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' }),
      `${orgName}_Data_Archive.json`,
    );
    setLast(`JSON, ${new Date().toLocaleTimeString()}`);
  };

  const downloadCsv = () => {
    if (!donations.length) return;
    exportDonationsCSV(donations, `${orgName}_Data_Export`);
    setLast(`CSV, ${new Date().toLocaleTimeString()}`);
  };

  return (
    <SettingsGroup
      title="Data archive"
      description="A complete export of the organization's records for your own backup. This is the one export that stays in Settings, because it is about the organization, not a report."
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.6rem',
          padding: '0.95rem 0',
        }}
      >
        <SettingsCtaButton variant="secondary" onClick={downloadJson} disabled={!ready}>
          <Database size={14} aria-hidden /> Download JSON
        </SettingsCtaButton>
        <SettingsCtaButton
          variant="secondary"
          onClick={downloadCsv}
          disabled={!ready || donations.length === 0}
        >
          Download CSV
        </SettingsCtaButton>
        <span style={{ fontSize: '0.78rem', color: T.muted }}>
          {loading
            ? 'Reading records.'
            : ready
              ? `${donations.length} gifts, ${(data?.grants ?? []).length} grants, ${(data?.team ?? []).length} team members.`
              : 'Records are not available yet.'}
          {last ? ` Last download: ${last}.` : ''}
        </span>
      </div>
    </SettingsGroup>
  );
};
