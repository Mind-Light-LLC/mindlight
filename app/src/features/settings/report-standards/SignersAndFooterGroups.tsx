import type { ReactNode } from 'react';
import { FileSignature } from 'lucide-react';
import { SettingsToggle } from '../components/settingsUi';
import { SettingsField, SettingsGroup, SettingsRow } from '../shell';
import type { ReportStandardsDraft } from './useReportStandardsForm';

/**
 * The approval block defaults and the footer toggles of Report standards
 * (T398). Split from the panel so each file stays readable; the panel owns
 * the form, these groups only render the fields it hands them.
 */
export type SignersAndFooterGroupsProps = {
  draft: ReportStandardsDraft;
  editable: boolean;
  hasEin: boolean;
  /** The Section 501(c)(3) sentence as it would print, or null. */
  taxExemptLine: string | null;
  fiscalYear: string;
  orgProfileDoor: ReactNode;
  onText: (key: keyof ReportStandardsDraft) => (value: string) => void;
  onToggle: (key: keyof ReportStandardsDraft) => (value: boolean) => void;
};

const FIELD_GRID = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
  gap: '1.1rem',
  padding: '1.1rem 0',
} as const;

export const SignersAndFooterGroups = ({
  draft,
  editable,
  hasEin,
  taxExemptLine,
  fiscalYear,
  orgProfileDoor,
  onText: change,
  onToggle: toggle,
}: SignersAndFooterGroupsProps) => (
  <>
    <SettingsGroup
      title="Who prepares, reviews and signs"
      description="Defaults for the approval block. A report can override them; the trail records who actually did it."
    >
      <div style={FIELD_GRID}>
        <SettingsField
          label="Prepared by"
          icon={<FileSignature size={13} aria-hidden />}
          value={draft.preparerName}
          onChange={change('preparerName')}
          placeholder="A. Rivera"
          readOnly={!editable}
        />
        <SettingsField
          label="Their title"
          value={draft.preparerTitle}
          onChange={change('preparerTitle')}
          placeholder="Finance Manager"
          readOnly={!editable}
        />
        <SettingsField
          label="Reviewed by"
          icon={<FileSignature size={13} aria-hidden />}
          value={draft.reviewerName}
          onChange={change('reviewerName')}
          placeholder="M. Okafor"
          readOnly={!editable}
        />
        <SettingsField
          label="Their title"
          value={draft.reviewerTitle}
          onChange={change('reviewerTitle')}
          placeholder="Treasurer"
          readOnly={!editable}
        />
        <SettingsField
          label="Letters signed by"
          icon={<FileSignature size={13} aria-hidden />}
          value={draft.signerName}
          onChange={change('signerName')}
          placeholder="J. Whitfield"
          readOnly={!editable}
        />
        <SettingsField
          label="Their title"
          value={draft.signerTitle}
          onChange={change('signerTitle')}
          placeholder="Executive Director"
          readOnly={!editable}
        />
      </div>
      <SettingsRow
        label="Fiscal year"
        description={
          <>
            {fiscalYear}, from Organization. {orgProfileDoor}
          </>
        }
      />
    </SettingsGroup>

    <SettingsGroup
      title="Footer and disclosures"
      description="The lines at the bottom of the page. Each one is chosen, not typed, so nobody can print a claim the record does not support."
    >
      <SettingsRow
        first
        label="Unaudited management report"
        description="On board and internal reports until an auditor's report is attached."
        control={
          <SettingsToggle
            label="Unaudited management report"
            checked={draft.unaudited}
            onChange={toggle('unaudited')}
            disabled={!editable}
          />
        }
      />
      <SettingsRow
        label="Estimates labeled"
        description='Derived figures print with the word "estimate" beside them, in every format.'
        control={
          <SettingsToggle
            label="Estimates labeled"
            checked={draft.estimatesLabeled}
            onChange={toggle('estimatesLabeled')}
            disabled={!editable}
          />
        }
      />
      <SettingsRow
        label="Tax-exempt statement on donor documents"
        description={
          hasEin
            ? taxExemptLine || 'Turn it on to print the Section 501(c)(3) line with your EIN.'
            : 'Not printing: no EIN on file. Add the EIN above and this line prints with it.'
        }
        control={
          <SettingsToggle
            label="Tax-exempt statement on donor documents"
            checked={draft.taxExemptLine}
            onChange={toggle('taxExemptLine')}
            disabled={!editable}
          />
        }
      />
      <SettingsRow
        label="Page numbers and organization name on every page"
        control={
          <SettingsToggle
            label="Page numbers and organization name on every page"
            checked={draft.pageNumbers}
            onChange={toggle('pageNumbers')}
            disabled={!editable}
          />
        }
      />
      <SettingsRow
        label='"DRAFT" until reviewed'
        description="Printed on every page until the reviewer marks a version reviewed."
        control={
          <SettingsToggle
            label="DRAFT until reviewed"
            checked={draft.draftWatermark}
            onChange={toggle('draftWatermark')}
            disabled={!editable}
          />
        }
      />
    </SettingsGroup>
  </>
);
