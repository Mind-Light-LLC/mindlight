import {
  CategoryChipField,
  ComposerSection,
  CountField,
  type CategoryOption,
} from '@features/creation-studio';
import { SpecialRequirementsTags } from '../components/wizard/StepComponents';
import {
  CHIP_STYLE,
  ERROR_TEXT_STYLE,
  FIELD_STYLE,
  HINT_STYLE,
  INPUT_STYLE,
  LABEL_STYLE,
  countFilled,
  selectedChipStyle,
} from './composerStyles';
import { VolunteerWhenFields } from './VolunteerWhenFields';
import { VolunteerWhereFields } from './VolunteerWhereFields';
import {
  VOLUNTEER_CATEGORY_EMOJI,
  VOLUNTEER_CATEGORY_LABELS,
  VOLUNTEER_CATEGORY_OPTIONS,
  VOLUNTEER_RECURRENCE_LABELS,
  VOLUNTEER_RECURRENCE_OPTIONS,
  type VolunteerCategory,
  type VolunteerOpportunityDraftPayload,
} from './volunteerOpportunityDraftContract';

/**
 * The volunteer-opportunity composer: the left pane of the Blueprint sheet,
 * grouped into sections exactly as the Programs composer is.
 *
 * This replaces the four-step wizard the modal ran. The field set is the same
 * one the wizard collected; what changed is that all of it is visible and
 * editable at once against a live preview, instead of behind Next / Back with
 * no way to see the record being made.
 *
 * "Where" sits above "When" and "Who you need" on purpose: the address
 * autocomplete opens a dropdown below its input, and as the last control on a
 * scrolling surface that dropdown was clipped by the panel edge.
 */
export interface VolunteerOpportunityComposerProps {
  draft: VolunteerOpportunityDraftPayload;
  accent: string;
  // eslint-disable-next-line no-unused-vars
  patch: (partial: Partial<VolunteerOpportunityDraftPayload>) => void;
  // eslint-disable-next-line no-unused-vars
  fieldError: (field: string) => string | undefined;
}

const CATEGORY_OPTIONS: CategoryOption[] = VOLUNTEER_CATEGORY_OPTIONS.map((value) => ({
  value,
  label: `${VOLUNTEER_CATEGORY_EMOJI[value]}  ${VOLUNTEER_CATEGORY_LABELS[value]}`,
}));

const RECURRENCE_OPTIONS: CategoryOption[] = VOLUNTEER_RECURRENCE_OPTIONS.map((value) => ({
  value,
  label: VOLUNTEER_RECURRENCE_LABELS[value],
}));

/** The sizes a shift is usually asked for. One tap instead of twenty stepper clicks. */
const CREW_PRESETS = [2, 5, 10, 20, 50, 100];

export function VolunteerOpportunityComposer({
  draft,
  accent,
  patch,
  fieldError,
}: VolunteerOpportunityComposerProps): JSX.Element {
  /** Picking a category seeds the emoji the card and the public listing show. */
  const selectCategory = (value: string | null): void => {
    if (value === null) {
      patch({ category: null });
      return;
    }
    patch({
      category: value,
      icon: VOLUNTEER_CATEGORY_EMOJI[value as VolunteerCategory] ?? draft.icon,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.45rem' }}>
      <ComposerSection
        label="Identity"
        accent={accent}
        filled={countFilled(draft.title, draft.description)}
      >
        <div style={FIELD_STYLE}>
          <label htmlFor="opportunity-title" style={LABEL_STYLE}>
            Opportunity title
          </label>
          <input
            id="opportunity-title"
            type="text"
            value={draft.title}
            aria-label="Opportunity title"
            aria-invalid={Boolean(fieldError('title'))}
            placeholder="e.g. Saturday Food Pantry Volunteer"
            onChange={(event) => patch({ title: event.target.value })}
            style={INPUT_STYLE}
          />
          {fieldError('title') ? <span style={ERROR_TEXT_STYLE}>{fieldError('title')}</span> : null}
        </div>

        <div style={FIELD_STYLE}>
          <label htmlFor="opportunity-description" style={LABEL_STYLE}>
            Description
          </label>
          <textarea
            id="opportunity-description"
            value={draft.description ?? ''}
            aria-label="Description"
            rows={4}
            placeholder="What volunteers will be doing, what to expect, and any perks..."
            onChange={(event) => patch({ description: event.target.value || null })}
            style={{ ...INPUT_STYLE, resize: 'vertical' }}
          />
          <span style={HINT_STYLE}>A stranger reads this before they sign up.</span>
        </div>
      </ComposerSection>

      <ComposerSection label="What it is" accent={accent} filled={countFilled(draft.category)}>
        <CategoryChipField
          label="Category"
          value={draft.category}
          options={CATEGORY_OPTIONS}
          accent={accent}
          onChange={selectCategory}
        />
        {fieldError('category') ? (
          <span style={ERROR_TEXT_STYLE}>{fieldError('category')}</span>
        ) : null}
      </ComposerSection>

      <ComposerSection
        label="Where"
        accent={accent}
        filled={countFilled(draft.is_virtual ? 'virtual' : draft.address)}
      >
        <VolunteerWhereFields draft={draft} accent={accent} patch={patch} />
      </ComposerSection>

      <ComposerSection
        label="When"
        hint="What a volunteer needs to plan around"
        accent={accent}
        filled={countFilled(draft.start_date, draft.start_time, draft.end_date, draft.end_time)}
      >
        <VolunteerWhenFields draft={draft} patch={patch} fieldError={fieldError} />

        <CategoryChipField
          label="Frequency"
          value={draft.recurrence}
          options={RECURRENCE_OPTIONS}
          accent={accent}
          onChange={(value) => patch({ recurrence: value ?? 'one_time' })}
        />
      </ComposerSection>

      <ComposerSection
        label="Who you need"
        accent={accent}
        filled={countFilled(draft.volunteers_needed, draft.requirements)}
      >
        <CountField
          label="Volunteers needed"
          id="opportunity-volunteers-needed"
          value={draft.volunteers_needed}
          onChange={(value) => patch({ volunteers_needed: value })}
        />
        <div role="group" aria-label="Common crew sizes" style={PRESET_ROW_STYLE}>
          {CREW_PRESETS.map((size) => {
            const pressed = draft.volunteers_needed === size;
            return (
              <button
                key={size}
                type="button"
                aria-pressed={pressed}
                onClick={() => patch({ volunteers_needed: size })}
                style={pressed ? selectedChipStyle(accent) : CHIP_STYLE}
              >
                {size}
              </button>
            );
          })}
        </div>
        {fieldError('volunteers_needed') ? (
          <span style={ERROR_TEXT_STYLE}>{fieldError('volunteers_needed')}</span>
        ) : null}

        <SpecialRequirementsTags
          value={draft.requirements ?? ''}
          onChange={(value: string) => patch({ requirements: value || null })}
        />
      </ComposerSection>

      <ComposerSection
        label="Who to ask"
        hint="Where a question goes"
        accent={accent}
        filled={countFilled(draft.contact_name, draft.contact_email)}
      >
        <div style={FIELD_STYLE}>
          <label htmlFor="opportunity-contact-name" style={LABEL_STYLE}>
            Contact name
          </label>
          <input
            id="opportunity-contact-name"
            type="text"
            value={draft.contact_name ?? ''}
            aria-label="Contact name"
            placeholder="Coordinator name"
            onChange={(event) => patch({ contact_name: event.target.value || null })}
            style={INPUT_STYLE}
          />
        </div>

        <div style={FIELD_STYLE}>
          <label htmlFor="opportunity-contact-email" style={LABEL_STYLE}>
            Contact email
          </label>
          <input
            id="opportunity-contact-email"
            type="email"
            value={draft.contact_email ?? ''}
            aria-label="Contact email"
            aria-invalid={Boolean(fieldError('contact_email'))}
            placeholder="email@org.org"
            onChange={(event) => patch({ contact_email: event.target.value || null })}
            style={INPUT_STYLE}
          />
          {fieldError('contact_email') ? (
            <span style={ERROR_TEXT_STYLE}>{fieldError('contact_email')}</span>
          ) : null}
        </div>
      </ComposerSection>
    </div>
  );
}

const PRESET_ROW_STYLE = {
  display: 'flex',
  flexWrap: 'wrap' as const,
  gap: '0.5rem',
};
