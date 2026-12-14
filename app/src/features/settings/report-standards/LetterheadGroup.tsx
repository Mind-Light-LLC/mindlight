import type { CSSProperties, ReactNode } from 'react';
import { Building2, Globe, Hash, MapPin, Phone, ScrollText } from 'lucide-react';
import { DOCUMENT_PAPER, type Letterhead } from '@lib/export/reportStandards';
import { UsStateSelect } from '@components/ui/UsStateSelect';
import { displayUsPhone } from '@lib/usPhone';
import { SettingsField, SettingsGroup, SettingsRow } from '../shell';
import type { ReportStandardsDraft } from './useReportStandardsForm';

/**
 * The Letterhead group of Report standards (T398): the header of every page.
 * The logo and name are read here and edited in Organization profile; the
 * address and EIN are edited here; phone and website are read-only with the
 * editor that owns them named in the hint.
 */
export type LetterheadGroupProps = {
  draft: ReportStandardsDraft;
  editable: boolean;
  hasEin: boolean;
  letterhead: Letterhead;
  accent: string;
  logoUrl: string;
  orgProfileDoor: ReactNode;
  onText: (key: keyof ReportStandardsDraft) => (value: string) => void;
};

const FIELD_GRID: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
  gap: '1.1rem',
  padding: '1.1rem 0',
};

export const LetterheadGroup = ({
  draft,
  editable,
  hasEin,
  letterhead,
  accent,
  logoUrl,
  orgProfileDoor,
  onText: change,
}: LetterheadGroupProps) => (
  <SettingsGroup
    title="Letterhead"
    description="The header of every page. The logo and name come from Organization; the address and EIN are what a funder, the IRS and a donor's tax preparer look for."
  >
    <SettingsRow
      first
      icon={<Building2 size={13} aria-hidden />}
      label={logoUrl ? 'Logo set' : 'No logo added'}
      description={
        <>
          {logoUrl
            ? 'The same mark Organization and the Giving Map use. '
            : 'Reports print your initial until a logo is added. '}
          {orgProfileDoor}
        </>
      }
      control={
        logoUrl ? (
          <img
            src={logoUrl}
            alt={`${letterhead.orgName} logo`}
            width={44}
            height={44}
            style={{ width: 44, height: 44, objectFit: 'contain', borderRadius: 8 }}
          />
        ) : (
          <span
            aria-hidden
            style={{
              display: 'grid',
              placeItems: 'center',
              width: 44,
              height: 44,
              borderRadius: 8,
              background: accent,
              color: DOCUMENT_PAPER.ground,
              fontWeight: 700,
            }}
          >
            {letterhead.displayName.charAt(0).toUpperCase() || 'O'}
          </span>
        )
      }
    />
    <div style={FIELD_GRID}>
      <SettingsField
        label="Legal name on documents"
        icon={<ScrollText size={13} aria-hidden />}
        value={draft.legalName}
        onChange={change('legalName')}
        placeholder={letterhead.orgName}
        hint="Blank uses the organization name. Fill it only if the IRS letter names something longer."
        readOnly={!editable}
        fullWidth
      />
      <SettingsField
        label="Mailing address"
        icon={<MapPin size={13} aria-hidden />}
        value={draft.mailing_address}
        onChange={change('mailing_address')}
        placeholder="412 River Road, Suite 2"
        readOnly={!editable}
        fullWidth
      />
      <SettingsField
        label="City"
        value={draft.city}
        onChange={change('city')}
        placeholder="Riverbend"
        readOnly={!editable}
      />
      <SettingsField
        label="State"
        value={draft.state}
        readOnly={!editable}
        control={
          <UsStateSelect
            aria-label="State"
            value={draft.state}
            disabled={!editable}
            onChange={change('state')}
          />
        }
      />
      <SettingsField
        label="ZIP"
        value={draft.postal_code}
        onChange={change('postal_code')}
        placeholder="80401"
        readOnly={!editable}
      />
      <SettingsField
        label="EIN"
        icon={<Hash size={13} aria-hidden />}
        value={draft.ein}
        onChange={change('ein')}
        placeholder="00-0000000"
        hint={
          hasEin
            ? 'Turns on the tax-deductible wording on receipts and statements.'
            : 'Without it, receipts and statements print without the 501(c)(3) line.'
        }
        readOnly={!editable}
      />
      <SettingsField
        label="Phone"
        icon={<Phone size={13} aria-hidden />}
        value={displayUsPhone(letterhead.phone)}
        placeholder="Not on file"
        hint="From Organization."
        readOnly
      />
      <SettingsField
        label="Website"
        icon={<Globe size={13} aria-hidden />}
        value={letterhead.website ?? ''}
        placeholder="Not on file"
        hint="Set on the Giving Map, with your public profile."
        readOnly
      />
    </div>
  </SettingsGroup>
);
