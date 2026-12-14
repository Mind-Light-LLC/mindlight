import {
  CategoryChipField,
  controlFieldStyle,
  controlLabelStyle,
  controlInputStyle,
  controlHintBlockStyle,
  type CategoryOption,
} from '@features/creation-studio';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import type { CampaignDraftPayload } from './campaignDraftContract';

/**
 * Who runs the campaign, and who hears how it is going.
 *
 * The wizard gave each of these a step of its own (Team, then Reporting), which
 * meant a two-person org clicked through four screens to say "me, monthly".
 * They are two short sections here, and Reporting starts collapsed because its
 * default (monthly, nobody CC'd) is right for most orgs.
 */
export interface TeamMemberOption {
  id: string;
  name: string;
  role?: string | null;
}

export interface CampaignPeopleFieldsProps {
  draft: CampaignDraftPayload;
  teamMembers: TeamMemberOption[];
  accent: string;
  // eslint-disable-next-line no-unused-vars
  patch: (partial: Partial<CampaignDraftPayload>) => void;
}

// The kit's field styles, not a fourth private copy of them.
const FIELD_STYLE = controlFieldStyle;
const LABEL_STYLE = controlLabelStyle;
const INPUT_STYLE = controlInputStyle;
const HINT_STYLE = controlHintBlockStyle;

export const REPORTING_OPTIONS: CategoryOption[] = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
];

/** Assignment ids the sheet understands, whatever shape the row arrived in. */
function assignedIds(assignments: unknown[]): string[] {
  return assignments
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      if (entry && typeof entry === 'object') {
        const id = (entry as Record<string, unknown>).id;
        return typeof id === 'string' ? id : '';
      }
      return '';
    })
    .filter((id) => id !== '');
}

export function CampaignPeopleFields({
  draft,
  teamMembers,
  accent,
  patch,
}: CampaignPeopleFieldsProps): JSX.Element {
  const assigned = assignedIds(draft.teamAssignments);

  const toggle = (id: string): void => {
    const next = assigned.includes(id) ? assigned.filter((x) => x !== id) : [...assigned, id];
    patch({ teamAssignments: next });
  };

  return (
    <>
      <div style={FIELD_STYLE}>
        <label htmlFor="campaign-manager" style={LABEL_STYLE}>
          Who is leading it
        </label>
        <CustomSelect
          id="campaign-manager"
          value={draft.campaignManager ?? ''}
          aria-label="Who is leading it"
          onChange={(event) => patch({ campaignManager: event.target.value || null })}
          style={INPUT_STYLE}
        >
          <option value="">Nobody yet</option>
          {teamMembers.map((member) => (
            <option key={member.id} value={member.id}>
              {member.name}
              {member.role ? ` — ${member.role}` : ''}
            </option>
          ))}
        </CustomSelect>
        {teamMembers.length === 0 ? (
          <span style={HINT_STYLE}>
            Nobody is on your team yet. You can come back and set this once somebody is.
          </span>
        ) : null}
      </div>

      {teamMembers.length > 0 ? (
        <div style={FIELD_STYLE}>
          <span style={LABEL_STYLE}>Who else is working on it</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            {teamMembers.map((member) => (
              <span
                key={member.id}
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                <Checkbox
                  checked={assigned.includes(member.id)}
                  color={accent}
                  aria-label={member.name}
                  onChange={() => toggle(member.id)}
                />
                <span style={{ fontSize: '0.85rem', color: controlLabelStyle.color }}>
                  {member.name}
                </span>
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}

/** The reporting section body: cadence, and who gets the update. */
export function CampaignReportingFields({
  draft,
  accent,
  patch,
}: Omit<CampaignPeopleFieldsProps, 'teamMembers'>): JSX.Element {
  const recipients = draft.reportingRecipients
    .filter((entry): entry is string => typeof entry === 'string')
    .join(', ');

  return (
    <>
      <CategoryChipField
        label="How often you report"
        value={draft.reportingFrequency}
        options={REPORTING_OPTIONS}
        accent={accent}
        onChange={(value) => patch({ reportingFrequency: value ?? 'monthly' })}
      />

      <div style={FIELD_STYLE}>
        <label htmlFor="campaign-recipients" style={LABEL_STYLE}>
          Who gets the update
        </label>
        <input
          id="campaign-recipients"
          type="text"
          value={recipients}
          aria-label="Who gets the update"
          placeholder="board@org.org, director@org.org"
          onChange={(event) =>
            patch({
              reportingRecipients: event.target.value
                .split(',')
                .map((part) => part.trim())
                .filter((part) => part !== ''),
            })
          }
          style={INPUT_STYLE}
        />
        <span style={HINT_STYLE}>
          Email addresses, separated by commas. Leave it empty and the update just lives in the
          workspace.
        </span>
      </div>
    </>
  );
}
