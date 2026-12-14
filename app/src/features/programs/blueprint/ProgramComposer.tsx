import React from 'react';
import {
  controlLabelStyle,
  controlInputStyle,
  controlHintBlockStyle,
  controlErrorStyle,
  controlFieldStyle,
  CategoryChipField,
  CategoryChipMultiField,
  ComposerSection,
  CurrencyField,
  DateField,
  ProvenanceChipRow,
  type CategoryOption,
  type ProvenanceDriver,
} from '@features/creation-studio';
import Checkbox from '@components/ui/Checkbox';
import { ProgramCoverField } from './ProgramCoverField';
import { ProgramOwnershipFields } from './ProgramOwnershipFields';
import { ProgramCaseFieldsSection } from './ProgramCaseFieldsSection';
import type { ProgramDraftPayload } from './programDraftContract';
import type { RosterMember } from '../utils/programStaff';

/**
 * The Programs composer: the left pane of the Blueprint sheet, grouped.
 *
 * WHY IT MOVED OUT OF THE SHEET. It was a flat column of ten controls inline in
 * `ProgramBlueprintSheet`, and the creation guideline roughly doubles the field
 * count. Sections give the answers that belong together a shared heading and a
 * filled count, so a person can see what is still blank without scrolling the
 * whole thing; splitting the file keeps both halves inside the modularity
 * budget rather than pushing the sheet past it.
 *
 * Everything still writes through `PROGRAM_DRAFT_CONTRACT`.
 *
 * THREE CONTROLS CAME OUT on 2026-08-13, at his direction, and the reasoning is
 * worth keeping because the columns all still exist:
 *
 * - **Beneficiaries served.** A number nobody could answer honestly at creation
 *   time; it belongs to reporting, once the program has run.
 * - **Point of contact.** It asked, separately, for one of the people the staff
 *   picker had just collected. The lead is now the first person assigned (see
 *   `toCreateData`), so the column keeps its meaning without asking twice.
 * - **Staff count.** A hand-typed fallback for a roster the sheet now collects
 *   properly. `assigned_staff.length` was already winning over it on save.
 */
export interface ProgramComposerProps {
  draft: ProgramDraftPayload;
  categoryOptions: CategoryOption[];
  frequencyOptions: CategoryOption[];
  scale: React.ComponentProps<typeof CurrencyField>['scale'];
  roster: RosterMember[];
  accent: string;
  /** Scopes the cover upload path. */
  nonprofitId?: string;
  // eslint-disable-next-line no-unused-vars
  patch: (partial: Partial<ProgramDraftPayload>) => void;
  // eslint-disable-next-line no-unused-vars
  fieldError: (field: string) => string | undefined;
}

/** How many of a section's fields carry a value. Drives the "n set" badge. */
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
const ERROR_TEXT_STYLE = controlErrorStyle;

export function ProgramComposer({
  draft,
  categoryOptions,
  frequencyOptions,
  scale,
  roster,
  accent,
  nonprofitId,
  patch,
  fieldError,
}: ProgramComposerProps): JSX.Element {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.45rem' }}>
      <ComposerSection
        label="Identity"
        accent={accent}
        filled={countFilled(draft.name, draft.cover_image_url, draft.public_blurb)}
      >
        {/* The cover leads. It was the last field of a wizard nobody could
            reach; here it is the first thing on the screen, which is also the
            order the live preview reads in. */}
        <ProgramCoverField
          coverImageUrl={draft.cover_image_url}
          category={draft.category}
          color={draft.color}
          name={draft.name}
          nonprofitId={nonprofitId}
          accent={accent}
          iconId={draft.iconId}
          onChange={(next) => patch(next)}
        />

        <div style={FIELD_STYLE}>
          <label htmlFor="program-name" style={LABEL_STYLE}>
            Program name
          </label>
          <input
            id="program-name"
            type="text"
            value={draft.name}
            aria-label="Program name"
            aria-invalid={Boolean(fieldError('name'))}
            onChange={(event) => patch({ name: event.target.value })}
            style={INPUT_STYLE}
          />
          {fieldError('name') ? <span style={ERROR_TEXT_STYLE}>{fieldError('name')}</span> : null}
        </div>

        <div style={FIELD_STYLE}>
          <label htmlFor="program-description" style={LABEL_STYLE}>
            Description
          </label>
          <textarea
            id="program-description"
            value={draft.description ?? ''}
            aria-label="Description"
            rows={3}
            onChange={(event) => patch({ description: event.target.value || null })}
            style={{ ...INPUT_STYLE, resize: 'vertical' }}
          />
          <span style={HINT_STYLE}>What your team needs to know. Stays internal.</span>
        </div>

        {/*
          Two descriptions on purpose. The public profile falls back to
          `description` when `public_blurb` is empty, which is how an internal
          note reaches a stranger's screen; there was no way to set the blurb
          anywhere in the product before this.
        */}
        <div style={FIELD_STYLE}>
          <label htmlFor="program-public-blurb" style={LABEL_STYLE}>
            Public blurb
          </label>
          <textarea
            id="program-public-blurb"
            value={draft.public_blurb ?? ''}
            aria-label="Public blurb"
            rows={2}
            maxLength={PUBLIC_BLURB_MAX}
            onChange={(event) => patch({ public_blurb: event.target.value || null })}
            style={{ ...INPUT_STYLE, resize: 'vertical' }}
          />
          <span
            style={{ ...HINT_STYLE, alignSelf: 'flex-end', fontVariantNumeric: 'tabular-nums' }}
          >
            {(draft.public_blurb ?? '').length} / {PUBLIC_BLURB_MAX}
          </span>
        </div>
      </ComposerSection>

      <ComposerSection label="What it is" accent={accent} filled={draft.categories.length}>
        <CategoryChipMultiField
          label="Category"
          hint="Pick as many as fit. The first one is the program's main category, and it is the one the card and the public profile show."
          value={draft.categories}
          options={categoryOptions}
          accent={accent}
          onChange={(categories) => patch({ categories, category: categories[0] ?? null })}
        />
      </ComposerSection>

      <ComposerSection
        label="When it runs"
        hint="What a family needs to know"
        accent={accent}
        filled={countFilled(draft.frequency, draft.start_date)}
      >
        <CategoryChipField
          label="Frequency"
          value={draft.frequency}
          options={frequencyOptions}
          accent={accent}
          onChange={(value) => patch({ frequency: value })}
        />

        <DateField
          label="Start date"
          id="program-start-date"
          value={draft.start_date}
          onChange={(value) => patch({ start_date: value })}
        />
      </ComposerSection>

      <ComposerSection
        label="Reach and money"
        accent={accent}
        filled={countFilled(draft.budget, draft.location)}
      >
        <CurrencyField
          label="Budget"
          id="program-budget"
          value={draft.budget}
          scale={scale}
          onChange={(value) => patch({ budget: value })}
        />

        <div style={FIELD_STYLE}>
          <label htmlFor="program-location" style={LABEL_STYLE}>
            Location
          </label>
          <input
            id="program-location"
            type="text"
            value={draft.location ?? ''}
            aria-label="Location"
            onChange={(event) => patch({ location: event.target.value || null })}
            style={INPUT_STYLE}
          />
        </div>
      </ComposerSection>

      <ComposerSection
        label="Who runs it"
        accent={accent}
        filled={countFilled(draft.assigned_staff)}
      >
        <ProgramOwnershipFields
          roster={roster}
          assignedStaff={draft.assigned_staff}
          leadTeamMemberId={draft.lead_team_member_id}
          onChange={patch}
          labelStyle={LABEL_STYLE}
          fieldStyle={FIELD_STYLE}
          accent={accent}
        />
      </ComposerSection>

      <ProgramCaseFieldsSection draft={draft} accent={accent} patch={patch} />

      <ComposerSection
        label="The public face"
        hint="What a stranger sees"
        accent={accent}
        filled={draft.show_in_public_profile ? 1 : 0}
      >
        {/*
          The toggle is the whole private/public boundary for a program, and
          until now the only ways to move it were a Phil skill and the giving
          map composer. Somebody creating a program could not see that the
          decision existed.
        */}
        <div style={{ ...FIELD_STYLE, gap: '0.3rem' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Checkbox
              checked={draft.show_in_public_profile}
              color={accent}
              aria-label="Show this program publicly"
              onChange={(event) => patch({ show_in_public_profile: event.target.checked })}
            />
            <span style={LABEL_STYLE}>Show this program publicly</span>
          </span>
          <span style={{ ...HINT_STYLE, paddingLeft: '1.6rem' }}>
            Appears on your public profile and the giving map. Only the blurb, cover, category and
            location are shown; budget, staff and beneficiaries never are.
          </span>
        </div>
      </ComposerSection>

      <ProvenanceChipRow
        value={draft.drivers}
        accent={accent}
        onChange={(drivers: ProvenanceDriver[]) => patch({ drivers })}
      />
    </div>
  );
}

/** The public profile truncates past this, so the counter should agree with it. */
const PUBLIC_BLURB_MAX = 240;
