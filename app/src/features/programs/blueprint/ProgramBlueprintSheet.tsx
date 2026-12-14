import React from 'react';
import {
  BlueprintSheet,
  WhyNowStrip,
  draftCompletion,
  type CategoryOption,
  type WhyNowSuggestion,
} from '@features/creation-studio';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { PROGRAM_TEMPLATES } from '../templates';
import { programCategoryGlyph } from '../components/programCategoryGlyph';
import {
  PROGRAM_CATEGORY_LABELS,
  PROGRAM_CATEGORY_OPTIONS,
  PROGRAM_DRAFT_CONTRACT,
  toCreateData,
  toUpdateData,
  type ProgramDraftPayload,
} from './programDraftContract';
import { templateToDraft } from './templateToDraft';
import { useProgramWhyNow } from './useProgramWhyNow';
import { ProgramComposer } from './ProgramComposer';
import type { RosterMember } from '../utils/programStaff';
import { ProgramDraftPreview } from './ProgramDraftPreview';

/**
 * The Programs Blueprint sheet: composes the record-agnostic BlueprintSheet with
 * the typed controls, the Why now strip, and the live ProgramCard preview.
 * Validates via PROGRAM_DRAFT_CONTRACT; create and edit both save through the
 * existing `handleSave` path (toCreateData / toUpdateData). At the plan limit the
 * create action disables with honest copy.
 */
export interface ProgramBlueprintSheetProps {
  open: boolean;
  onClose: () => void;
  mode: 'create' | 'edit';
  initialDraft: ProgramDraftPayload;
  nonprofitId?: string;
  programs: Array<Record<string, unknown>>;
  isAtLimit: boolean;
  /** The org's team, so a program can name who runs it and who to contact. */
  roster?: RosterMember[];
  onSave: (formData: Record<string, unknown>) => Promise<void> | void;
  accent?: string;
}

const FREQUENCY_OPTIONS: CategoryOption[] = [
  { value: 'Daily', label: 'Daily' },
  { value: 'Weekly', label: 'Weekly' },
  { value: 'Bi-Weekly', label: 'Bi-Weekly' },
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Year-Round', label: 'Year-Round' },
  { value: 'Seasonal', label: 'Seasonal' },
];

export function ProgramBlueprintSheet({
  open,
  onClose,
  mode,
  initialDraft,
  nonprofitId,
  programs,
  isAtLimit,
  roster = [],
  onSave,
  accent = DASHBOARD_TAB_ACCENTS.programs,
}: ProgramBlueprintSheetProps): JSX.Element {
  const [draft, setDraft] = React.useState<ProgramDraftPayload>(initialDraft);
  const [issues, setIssues] = React.useState<Array<{ field: string; message: string }>>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    setDraft(initialDraft);
    setIssues([]);
    setError(null);
    setBusy(false);
  }, [initialDraft]);

  const { facts, suggestions, scale } = useProgramWhyNow({ nonprofitId, programs });

  const categoryOptions = React.useMemo<CategoryOption[]>(() => {
    // Each chip carries the category's own gradient stop, the same hex the
    // card and the cover fallback already use for that category, so the picker
    // agrees with what gets rendered rather than inventing a second palette.
    const base = PROGRAM_CATEGORY_OPTIONS.map((value) => ({
      value,
      label: PROGRAM_CATEGORY_LABELS[value],
      color: programCategoryGlyph(value).stop,
    }));
    const known = new Set<string>(PROGRAM_CATEGORY_OPTIONS);
    const extras = Array.from(
      new Set(
        programs
          .map((p) => (typeof p.category === 'string' ? p.category.trim().toLowerCase() : ''))
          .filter((c) => c && !known.has(c)),
      ),
    ).map((value) => ({
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1),
      color: programCategoryGlyph(value).stop,
    }));
    return [...base, ...extras];
  }, [programs]);

  const patch = (partial: Partial<ProgramDraftPayload>): void =>
    setDraft((prev) => ({ ...prev, ...partial }));

  const fieldError = (field: string): string | undefined =>
    issues.find((issue) => issue.field === field)?.message;

  const handlePrimary = async (): Promise<void> => {
    const result = PROGRAM_DRAFT_CONTRACT.validate(draft);
    // `in` narrowing (not the boolean discriminant) because this repo compiles
    // with strictNullChecks off, where discriminated-union narrowing does not fire.
    if ('issues' in result) {
      setIssues(result.issues);
      setError(null);
      return;
    }
    setIssues([]);
    setError(null);
    setBusy(true);
    try {
      await onSave(mode === 'edit' ? toUpdateData(result.draft) : toCreateData(result.draft));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save. Your changes are kept.');
    } finally {
      setBusy(false);
    }
  };

  const handleSuggestion = (suggestion: WhyNowSuggestion): void => {
    const template = PROGRAM_TEMPLATES.find((entry) => entry.id === suggestion.id);
    if (!template) return;
    setDraft(templateToDraft(template));
    setIssues([]);
  };

  const atCreateLimit = mode === 'create' && isAtLimit;

  // What the rail measures. Name is required, so it carries double weight; the
  // rest are the answers that make a program legible to a stranger and to the
  // team, in the order the composer asks for them.
  const completion = draftCompletion([
    { value: draft.name, required: true },
    { value: draft.cover_image_url ?? draft.color },
    { value: draft.description },
    { value: draft.public_blurb },
    { value: draft.category },
    { value: draft.frequency },
    { value: draft.start_date },
    { value: draft.budget },
    { value: draft.location },
    { value: draft.assigned_staff },
    { value: draft.show_in_public_profile },
  ]);

  const composer = (
    <ProgramComposer
      draft={draft}
      categoryOptions={categoryOptions}
      frequencyOptions={FREQUENCY_OPTIONS}
      scale={scale}
      roster={roster}
      accent={accent}
      nonprofitId={nonprofitId}
      patch={patch}
      fieldError={fieldError}
    />
  );

  return (
    <BlueprintSheet
      open={open}
      onClose={onClose}
      title={mode === 'edit' ? 'Edit program' : 'New program'}
      ariaLabel={mode === 'edit' ? 'Edit program' : 'Create a program'}
      accent={accent}
      whyNow={
        <WhyNowStrip
          facts={facts}
          suggestions={mode === 'create' ? suggestions : []}
          onSelectSuggestion={mode === 'create' ? handleSuggestion : undefined}
          accent={accent}
        />
      }
      composer={composer}
      preview={<ProgramDraftPreview draft={draft} accent={accent} />}
      primaryLabel={mode === 'edit' ? 'Save changes' : 'Create program'}
      onPrimary={() => void handlePrimary()}
      primaryDisabled={atCreateLimit}
      busy={busy}
      error={error}
      completion={completion}
      footerNote={atCreateLimit ? "You have reached your plan's program limit." : undefined}
      data-testid="program-blueprint-sheet"
    />
  );
}
