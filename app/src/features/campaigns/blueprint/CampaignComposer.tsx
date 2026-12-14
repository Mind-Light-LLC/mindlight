import React from 'react';
import {
  controlLabelStyle,
  controlInputStyle,
  controlHintBlockStyle,
  controlErrorStyle,
  controlFieldStyle,
  CategoryChipField,
  ComposerSection,
  CurrencyField,
  DateField,
  ProvenanceChipRow,
  type CategoryOption,
  type CurrencyFieldProps,
  type ProvenanceDriver,
} from '@features/creation-studio';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import StepLineItems from '../wizard/components/StepLineItems';
import { CAMPAIGN_TYPES } from '../wizard/campaignUtils';
import { AutoGrowTextarea } from './AutoGrowTextarea';
import { CampaignComposerHeaderBar } from './CampaignDraftingPanel';
import { CampaignIntentFields } from './CampaignIntentFields';
import type { CampaignOrgUnderstanding } from './campaignOrgContext';
import {
  CampaignPeopleFields,
  CampaignReportingFields,
  type TeamMemberOption,
} from './CampaignPeopleFields';
import type { CampaignDraftPayload } from './campaignDraftContract';

/**
 * The Campaigns composer: the left pane of the Blueprint sheet.
 *
 * This replaces a five-step wizard (Basics, Line items, Team, Checklist,
 * Reporting). Every field it collected is still here except the pre-launch
 * checklist, which left on purpose: its eight items are development-office
 * vocabulary ("Complete Case Statement", "Identify Major Donor Prospects",
 * "Set Gift Levels"), which is the right list for a capital campaign at a shop
 * with a development director and a wall a two-person food bank running a
 * year-end appeal bounces off. It is not needed to create a campaign, and the
 * quiet-phase dashboard already edits it after one exists, so that is where it
 * lives now.
 *
 * The heavy sections start collapsed with their filled count showing, so the
 * sheet opens on the three answers every campaign needs (what it is called,
 * what kind it is, what it is asking for) rather than on twenty controls.
 */
export interface CampaignComposerProps {
  draft: CampaignDraftPayload;
  accent: string;
  scale: CurrencyFieldProps['scale'];
  teamMembers: TeamMemberOption[];
  programOptions: Array<{ id: string; name: string }>;
  /** Optional living org understanding for curated types, past reuse, and Phil drafts. */
  orgUnderstanding?: CampaignOrgUnderstanding | null;
  onDraftWithPhil?: () => void;
  onBackToIntent?: () => void;
  // eslint-disable-next-line no-unused-vars
  patch: (partial: Partial<CampaignDraftPayload>) => void;
  // eslint-disable-next-line no-unused-vars
  fieldError: (field: string) => string | undefined;
}

const TYPE_OPTIONS: CategoryOption[] = CAMPAIGN_TYPES.map((type) => ({
  value: type.id,
  label: `${type.icon}  ${type.label}`,
}));

const countFilled = (...values: unknown[]): number =>
  values.filter(
    (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length),
  ).length;

// The composer's field styles are the kit's, not this file's. Programs,
// Campaigns and Volunteers each carried a byte-identical private copy, so the
// invisible-label bug existed in three places at once. Aliased rather than
// renamed at every call site, to keep this diff about the styles.
const FIELD_STYLE = controlFieldStyle;
const LABEL_STYLE = controlLabelStyle;
const INPUT_STYLE = controlInputStyle;
const HINT_STYLE = controlHintBlockStyle;
const ERROR_STYLE = controlErrorStyle;

const TONE_BADGE_BASE: React.CSSProperties = {
  fontSize: '0.66rem',
  fontWeight: 700,
  letterSpacing: '0.05em',
  textTransform: 'uppercase',
  padding: '0.16rem 0.5rem',
  borderRadius: '999px',
};

const MORE_TYPES_BTN: React.CSSProperties = {
  alignSelf: 'flex-start',
  padding: '0.24rem 0.62rem',
  borderRadius: '999px',
  border: '1px dashed var(--ml-color-border-subtle, rgba(15,23,42,0.18))',
  background: 'transparent',
  color: 'var(--ml-color-text-muted, #64748b)',
  fontSize: '0.74rem',
  fontWeight: 600,
  cursor: 'pointer',
};

export function CampaignComposer({
  draft,
  accent,
  scale,
  teamMembers,
  programOptions,
  orgUnderstanding = null,
  onDraftWithPhil,
  onBackToIntent,
  patch,
  fieldError,
}: CampaignComposerProps): JSX.Element {
  const [showAllTypes, setShowAllTypes] = React.useState(false);
  const selectedType = CAMPAIGN_TYPES.find((type) => type.id === draft.campaignType);

  const visibleTypeOptions = React.useMemo(() => {
    if (!orgUnderstanding || showAllTypes) return TYPE_OPTIONS;
    const recommendedSet = new Set<string>(orgUnderstanding.recommendedTypes);
    const primary = TYPE_OPTIONS.filter(
      (opt) => recommendedSet.has(opt.value) || opt.value === draft.campaignType,
    );
    return primary.length > 0 ? primary : TYPE_OPTIONS;
  }, [orgUnderstanding, showAllTypes, draft.campaignType]);

  const hiddenTypeCount = TYPE_OPTIONS.length - visibleTypeOptions.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {orgUnderstanding && !draft.id && onBackToIntent ? (
        <CampaignComposerHeaderBar
          accent={accent}
          provenance={draft.draftProvenance}
          onBackToIntent={onBackToIntent}
          onDraftWithPhil={onDraftWithPhil}
        />
      ) : null}

      <ComposerSection
        label="Identity"
        accent={accent}
        filled={countFilled(draft.name, draft.impactStatement, draft.description)}
      >
        <div style={FIELD_STYLE}>
          <label htmlFor="campaign-name" style={LABEL_STYLE}>
            Campaign name
          </label>
          <input
            id="campaign-name"
            type="text"
            value={draft.name}
            aria-label="Campaign name"
            aria-invalid={Boolean(fieldError('name'))}
            placeholder="e.g. 2026 Year-End Appeal"
            onChange={(event) => patch({ name: event.target.value })}
            style={INPUT_STYLE}
          />
          {fieldError('name') ? <span style={ERROR_STYLE}>{fieldError('name')}</span> : null}
        </div>

        <div style={FIELD_STYLE}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
            }}
          >
            <label htmlFor="campaign-impact" style={LABEL_STYLE}>
              What it will change
            </label>
            <span
              style={{
                ...TONE_BADGE_BASE,
                background: `color-mix(in srgb, ${accent} 12%, transparent)`,
                color: accent,
              }}
            >
              Donor-facing
            </span>
          </div>
          <AutoGrowTextarea
            id="campaign-impact"
            value={draft.impactStatement ?? ''}
            ariaLabel="What it will change"
            minRows={3}
            tone="donor"
            accent={accent}
            placeholder="What a donor gets for their money, in plain words."
            onChange={(value) => patch({ impactStatement: value || null })}
          />
          <span style={HINT_STYLE}>This is what a donor reads on the giving page.</span>
        </div>

        <div style={FIELD_STYLE}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.5rem',
            }}
          >
            <label htmlFor="campaign-description" style={LABEL_STYLE}>
              Notes for your team
            </label>
            <span
              style={{
                ...TONE_BADGE_BASE,
                background: 'color-mix(in srgb, var(--ml-color-warning) 16%, transparent)',
                color: 'var(--ml-color-warning-ink)',
              }}
            >
              Internal note
            </span>
          </div>
          <AutoGrowTextarea
            id="campaign-description"
            value={draft.description ?? ''}
            ariaLabel="Notes for your team"
            minRows={3}
            tone="team"
            accent={accent}
            placeholder="Strategy, house rules, or handoff notes for your team."
            onChange={(value) => patch({ description: value || null })}
          />
          <span style={HINT_STYLE}>
            Stays internal. Expands automatically so nothing hides in a scroll box.
          </span>
        </div>
      </ComposerSection>

      <ComposerSection
        label="What kind"
        hint={
          orgUnderstanding
            ? `Curated for ${orgUnderstanding.orgName} · ${selectedType?.description ?? ''}`
            : selectedType?.description
        }
        accent={accent}
        filled={countFilled(draft.campaignType, draft.programId)}
      >
        <CategoryChipField
          label="Campaign type"
          value={draft.campaignType}
          options={visibleTypeOptions}
          accent={accent}
          onChange={(value) => patch({ campaignType: value ?? 'annual-fund' })}
        />
        {orgUnderstanding && hiddenTypeCount > 0 ? (
          <button type="button" onClick={() => setShowAllTypes(true)} style={MORE_TYPES_BTN}>
            + More types ({hiddenTypeCount})
          </button>
        ) : orgUnderstanding && showAllTypes ? (
          <button
            type="button"
            onClick={() => setShowAllTypes(false)}
            style={{ ...MORE_TYPES_BTN, border: 'none' }}
          >
            Show curated types only
          </button>
        ) : null}
        {fieldError('campaignType') ? (
          <span style={ERROR_STYLE}>{fieldError('campaignType')}</span>
        ) : null}

        <div style={FIELD_STYLE}>
          <label htmlFor="campaign-program" style={LABEL_STYLE}>
            Program it funds
          </label>
          <CustomSelect
            id="campaign-program"
            value={draft.programId ?? ''}
            aria-label="Program it funds"
            onChange={(event) => patch({ programId: event.target.value || null })}
            style={INPUT_STYLE}
          >
            <option value="">Not tied to one program</option>
            {programOptions.map((program) => (
              <option key={program.id} value={program.id}>
                {program.name}
              </option>
            ))}
          </CustomSelect>
          <span style={HINT_STYLE}>
            Optional. Tying it to a program is what lets the money show up against that work.
          </span>
        </div>
      </ComposerSection>

      <CampaignIntentFields
        draft={draft}
        accent={accent}
        orgUnderstanding={orgUnderstanding}
        patch={patch}
      />

      <ComposerSection
        label="The ask"
        accent={accent}
        filled={countFilled(draft.goal, draft.lineItems)}
      >
        <CurrencyField
          label="Goal"
          id="campaign-goal"
          value={draft.goal}
          scale={scale}
          onChange={(value) => patch({ goal: value })}
        />
        {fieldError('goal') ? <span style={ERROR_STYLE}>{fieldError('goal')}</span> : null}

        {/* The wizard's line-item editor, unchanged: it already does budget
            alignment against the goal, which is the part worth keeping. */}
        <StepLineItems
          formData={{ lineItems: draft.lineItems, goal: draft.goal ?? '' }}
          setFormData={(updater) => {
            const next =
              typeof updater === 'function'
                ? updater({ lineItems: draft.lineItems, goal: draft.goal ?? '' })
                : updater;
            patch({ lineItems: next.lineItems });
          }}
        />
        {fieldError('lineItems') ? (
          <span style={ERROR_STYLE}>{fieldError('lineItems')}</span>
        ) : null}
      </ComposerSection>

      <ComposerSection
        label="When"
        accent={accent}
        filled={countFilled(draft.startDate, draft.endDate)}
      >
        <DateField
          label="Start date"
          id="campaign-start"
          value={draft.startDate}
          onChange={(value) => patch({ startDate: value })}
        />
        <DateField
          label="End date"
          id="campaign-end"
          value={draft.endDate}
          onChange={(value) => patch({ endDate: value })}
        />
        {fieldError('endDate') ? <span style={ERROR_STYLE}>{fieldError('endDate')}</span> : null}
      </ComposerSection>

      <ComposerSection
        label="Who runs it"
        accent={accent}
        filled={countFilled(draft.campaignManager, draft.teamAssignments)}
      >
        <CampaignPeopleFields
          draft={draft}
          teamMembers={teamMembers}
          accent={accent}
          patch={patch}
        />
      </ComposerSection>

      <ComposerSection
        label="The public face"
        hint="What a stranger sees"
        accent={accent}
        filled={draft.showOnMap ? 1 : 0}
      >
        <div style={{ ...FIELD_STYLE, gap: '0.3rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Checkbox
              checked={draft.showOnMap}
              color={accent}
              aria-label="Show this campaign publicly"
              onChange={(event) => patch({ showOnMap: event.target.checked })}
            />
            <span style={LABEL_STYLE}>Show this campaign publicly</span>
          </span>
          <span style={{ ...HINT_STYLE, paddingLeft: '1.6rem' }}>
            Appears on your public profile and the giving map.
          </span>
        </div>

        {draft.showOnMap ? (
          <div style={FIELD_STYLE}>
            <label htmlFor="campaign-map-description" style={LABEL_STYLE}>
              The public line
            </label>
            <textarea
              id="campaign-map-description"
              value={draft.mapDescription ?? ''}
              aria-label="The public line"
              rows={2}
              onChange={(event) => patch({ mapDescription: event.target.value || null })}
              style={{ ...INPUT_STYLE, resize: 'vertical' }}
            />
            {fieldError('mapDescription') ? (
              <span style={ERROR_STYLE}>{fieldError('mapDescription')}</span>
            ) : (
              <span style={HINT_STYLE}>Falls back to what it will change, if you leave it.</span>
            )}
          </div>
        ) : null}
      </ComposerSection>

      <ComposerSection
        label="Reporting"
        hint="Monthly, to nobody in particular, unless you say otherwise"
        accent={accent}
        defaultOpen={false}
        filled={countFilled(draft.reportingRecipients)}
      >
        <CampaignReportingFields draft={draft} accent={accent} patch={patch} />
      </ComposerSection>

      <ProvenanceChipRow
        value={draft.drivers}
        accent={accent}
        onChange={(drivers: ProvenanceDriver[]) => patch({ drivers })}
      />
    </div>
  );
}
