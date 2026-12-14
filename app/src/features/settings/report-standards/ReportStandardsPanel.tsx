import type { CSSProperties } from 'react';
import { Palette } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { letterheadFrom, type PageSize } from '@lib/export/reportStandards';
import { resolveOrgLogoUrl } from '@lib/orgLogoUrl';
import { SettingsBackButton } from '../components/settingsUi';
import {
  SettingsGroup,
  SettingsPanelHeader,
  SettingsRow,
  SettingsSaveBar,
  SETTINGS_THEME as T,
} from '../shell';
import { DataArchiveGroup } from './DataArchiveGroup';
import { LetterheadGroup } from './LetterheadGroup';
import { LetterheadPreview, letterheadAccent } from './LetterheadPreview';
import { SignersAndFooterGroups } from './SignersAndFooterGroups';
import { standardsFrom, useReportStandardsForm } from './useReportStandardsForm';

/* ═══════════════════════════════════════════════════════════════════════════
   REPORT STANDARDS  (Settings > Organization, T398)

   What prints on every report, letter and statement the organization sends:
   the letterhead, the brand, who signs, and the lines the law or the auditor
   expects at the bottom. Set once here; every template reads it.

   Why it is here and not on each report. Dishant, 2026-09-15: "settings should
   have the standards setting like the logo, address, and other basic
   information that lives on each reporting document." Reports themselves live
   where their figures live (Finance, Grants, Donors, Programs); this panel owns
   only what every one of them shares.

   One editor per field. The name, logo and phone are Organization profile's;
   the website is the Giving Map's. They render read-only here with the door to
   the editor that owns them, because two editors over one record is how they
   drift apart (the reason Workspace > Public profile left the rail).
   ═══════════════════════════════════════════════════════════════════════════ */

export type ReportStandardsPanelProps = {
  nonprofit?: Record<string, unknown> | null;
  canManage?: boolean;
  onBack?: () => void;
  onRefresh?: (() => void) | null;
  /** Open another Settings panel (the rail's own navigation). */
  onOpenPanel?: ((panel: string) => void) | null;
};

const PAGE_OPTIONS = [
  { value: 'letter', label: 'Letter (8.5 by 11 in)' },
  { value: 'a4', label: 'A4 (210 by 297 mm)' },
];

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function fiscalYearLabel(nonprofit: Record<string, unknown> | null | undefined): string {
  const start = Number(nonprofit?.fiscal_year_start_month);
  const index = Number.isInteger(start) && start >= 1 && start <= 12 ? start : 1;
  const end = ((index + 10) % 12) + 1;
  return `${MONTHS[index - 1]} to ${MONTHS[end - 1]}`;
}

const linkButton: CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  font: 'inherit',
  color: T.gold,
  cursor: 'pointer',
  textDecoration: 'underline',
};

export const ReportStandardsPanel = ({
  nonprofit,
  canManage = true,
  onBack,
  onRefresh,
  onOpenPanel,
}: ReportStandardsPanelProps) => {
  const form = useReportStandardsForm(nonprofit, { onRefresh });
  const { draft, setField, dirty, saving, saved } = form;
  const editable = canManage && Boolean(nonprofit?.id);
  const change = (key: keyof typeof draft) => (value: string) => {
    if (editable) setField(key, value as never);
  };
  const toggle = (key: keyof typeof draft) => (value: boolean) => {
    if (editable) setField(key, value as never);
  };

  const logoUrl = resolveOrgLogoUrl(nonprofit) ?? '';
  // The preview reads the DRAFT, so a change shows on the paper before it is
  // saved, through the same derivation every exporter uses.
  const letterhead = letterheadFrom({
    ...nonprofit,
    logo_url: logoUrl || nonprofit?.logo_url,
    ein: draft.ein,
    mailing_address: draft.mailing_address,
    city: draft.city,
    state: draft.state,
    postal_code: draft.postal_code,
    report_standards: standardsFrom(draft),
  });
  const accent = letterheadAccent(letterhead.themeColor, nonprofit?.appearance);
  const hasEin = Boolean(draft.ein.trim());
  const orgProfileDoor = onOpenPanel ? (
    <button type="button" style={linkButton} onClick={() => onOpenPanel('organization-profile')}>
      Change it in Organization.
    </button>
  ) : (
    'Change it in Organization.'
  );

  return (
    <div style={{ width: '100%', paddingBottom: '2rem', fontFamily: T.font }}>
      {onBack && <SettingsBackButton onClick={onBack} />}
      <SettingsPanelHeader
        title="Report standards"
        description="What prints on every report, letter and statement this organization sends: the letterhead, the brand, who signs, and the lines the law or the auditor expects at the bottom. Set once here; every template reads it."
        note={canManage ? undefined : 'Only an administrator can change these.'}
      />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: '2rem',
          alignItems: 'start',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', minWidth: 0 }}>
          <LetterheadGroup
            draft={draft}
            editable={editable}
            hasEin={hasEin}
            letterhead={letterhead}
            accent={accent}
            logoUrl={logoUrl}
            orgProfileDoor={orgProfileDoor}
            onText={change}
          />

          <SettingsGroup
            title="Brand on paper"
            description="The one color that prints. Section headings, the top rule and the logo tile use it; nothing else on the page is colored."
          >
            <SettingsRow
              first
              icon={<Palette size={13} aria-hidden />}
              label="Accent"
              description="Shared with your public profile theme, so a report and the profile match."
              control={
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <span
                    aria-hidden
                    style={{ width: 18, height: 18, borderRadius: 5, background: accent }}
                  />
                  <span style={{ fontSize: '0.85rem', fontVariantNumeric: 'tabular-nums' }}>
                    {accent.toUpperCase()}
                  </span>
                </span>
              }
            />
            <SettingsRow
              htmlFor="report-page-size"
              label="Page"
              description="A4 for funders outside the US. Fonts are embedded, so the file opens the same everywhere."
              control={
                <CustomSelect
                  id="report-page-size"
                  aria-label="Page size"
                  value={draft.pageSize}
                  options={PAGE_OPTIONS}
                  disabled={!editable}
                  onChange={(ev) => setField('pageSize', ev.target.value as PageSize)}
                  style={{ minWidth: 190 }}
                />
              }
            />
          </SettingsGroup>

          <SignersAndFooterGroups
            draft={draft}
            editable={editable}
            hasEin={hasEin}
            taxExemptLine={letterhead.taxExemptLine}
            fiscalYear={fiscalYearLabel(nonprofit)}
            orgProfileDoor={orgProfileDoor}
            onText={change}
            onToggle={toggle}
          />

          <DataArchiveGroup nonprofit={nonprofit} />
        </div>

        <div style={{ position: 'sticky', top: 12, minWidth: 0 }}>
          <LetterheadPreview letterhead={letterhead} appearance={nonprofit?.appearance} />
        </div>
      </div>
      <SettingsSaveBar
        dirty={dirty}
        saving={saving}
        saved={saved}
        onSave={() => void form.save()}
        onDiscard={form.reset}
        saveLabel="Save report standards"
        disabled={!editable}
      />
    </div>
  );
};
