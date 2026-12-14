import React from 'react';
import { BlueprintSheet, WhyNowStrip, draftCompletion } from '@features/creation-studio';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { impactApi } from '@api';
import { mapNeedToLineItem } from '../campaign-wizard/formData';
import { CampaignComposer } from './CampaignComposer';
import { CampaignDraftPreview } from './CampaignDraftPreview';
import { CampaignDraftingPanel, CampaignIntentSummaryCard } from './CampaignDraftingPanel';
import { CampaignIntentGate } from './CampaignIntentGate';
import {
  draftCampaignFromUnderstanding,
  seedDraftFromPastCampaign,
  type CampaignOrgUnderstanding,
  type PastCampaignSummary,
} from './campaignOrgContext';
import { useCampaignWhyNow } from './useCampaignWhyNow';
import type { TeamMemberOption } from './CampaignPeopleFields';
import {
  CAMPAIGN_DRAFT_CONTRACT,
  campaignRecordToDraft,
  toSaveData,
  type CampaignDraftPayload,
  type CampaignMode,
} from './campaignDraftContract';

/**
 * The Campaigns Blueprint sheet.
 *
 * Replaces `CampaignWizard`: five steps, a footer of Back/Next, and no sight of
 * the campaign until it existed. Same save path (`handleSaveCampaign` still
 * owns permissions, the plan-limit branch, the `campaign_needs` sync and the
 * toasts), same fields minus the pre-launch checklist, which moved to the
 * quiet-phase dashboard where it was already editable.
 *
 * Line items are loaded here rather than by the caller because they live in
 * `campaign_needs`, a different table from the campaign row, and only the sheet
 * needs them.
 */
export interface CampaignBlueprintSheetProps {
  open: boolean;
  onClose: () => void;
  /** The row being edited, or a seed to start from. Absent means a new one. */
  campaign?: Record<string, unknown> | null;
  seedCampaign?: Record<string, unknown> | null;
  campaigns?: Array<Record<string, unknown>>;
  teamMembers?: TeamMemberOption[];
  programOptions?: Array<{ id: string; name: string }>;
  /** Optional living org understanding to curate types, reuse past campaigns, and draft with Phil. */
  orgUnderstanding?: CampaignOrgUnderstanding | null;
  /** Optional live Edge Function drafter (`blueprint-draft`). When absent, falls back to local synthesis. */
  onRequestDraft?: (params: {
    mode: CampaignMode;
    campaignType: string;
    programId: string | null;
  }) => Promise<Partial<CampaignDraftPayload> | null>;
  onSave: (formData: Record<string, unknown>) => Promise<unknown> | unknown;
  accent?: string;
}

export function CampaignBlueprintSheet({
  open,
  onClose,
  campaign = null,
  seedCampaign = null,
  campaigns = [],
  teamMembers = [],
  programOptions = [],
  orgUnderstanding = null,
  onRequestDraft,
  onSave,
  accent = DASHBOARD_TAB_ACCENTS.campaigns,
}: CampaignBlueprintSheetProps): JSX.Element {
  const source = campaign ?? seedCampaign;
  const editing = Boolean(campaign?.id);

  const makeInitialDraft = React.useCallback((): CampaignDraftPayload => {
    if (source) return campaignRecordToDraft(source);
    const base = CAMPAIGN_DRAFT_CONTRACT.empty();
    if (!orgUnderstanding) return base;
    return {
      ...base,
      campaignMode: orgUnderstanding.defaultMode,
      campaignType: orgUnderstanding.recommendedTypes[0] ?? base.campaignType,
    };
  }, [source, orgUnderstanding]);

  const [draft, setDraft] = React.useState<CampaignDraftPayload>(() => makeInitialDraft());
  const [stage, setStage] = React.useState<'intent' | 'drafting' | 'compose'>(() =>
    !editing && !seedCampaign && Boolean(orgUnderstanding) ? 'intent' : 'compose',
  );
  const [draftStep, setDraftStep] = React.useState(0);
  const [issues, setIssues] = React.useState<Array<{ field: string; message: string }>>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const draftTimersRef = React.useRef<number[]>([]);

  const clearDraftTimers = React.useCallback((): void => {
    draftTimersRef.current.forEach((id) => window.clearTimeout(id));
    draftTimersRef.current = [];
  }, []);

  React.useEffect(() => clearDraftTimers, [clearDraftTimers]);

  React.useEffect(() => {
    if (!open) return;
    clearDraftTimers();
    setDraft(makeInitialDraft());
    setDraftStep(0);
    setStage(!editing && !seedCampaign && Boolean(orgUnderstanding) ? 'intent' : 'compose');
    setIssues([]);
    setError(null);
    setBusy(false);
  }, [open, makeInitialDraft, editing, seedCampaign, orgUnderstanding, clearDraftTimers]);

  // What the money buys lives in `campaign_needs`. Isolated: a failure here
  // leaves the rest of the draft editable rather than blocking the sheet.
  const campaignId = typeof campaign?.id === 'string' ? campaign.id : null;
  React.useEffect(() => {
    if (!open || !campaignId) return undefined;
    let active = true;
    void (async () => {
      try {
        const { data, error: readError } = await impactApi.listCampaignNeeds(campaignId);
        if (!active || readError || !Array.isArray(data)) return;
        const sorted = [...data].sort(
          (a, b) =>
            ((a as Record<string, number>).sort_order ?? 0) -
            ((b as Record<string, number>).sort_order ?? 0),
        );
        setDraft((prev) => ({ ...prev, lineItems: sorted.map(mapNeedToLineItem) }));
      } catch {
        // Leave lineItems as parsed; the sheet stays usable.
      }
    })();
    return () => {
      active = false;
    };
  }, [open, campaignId]);

  const { facts, scale } = useCampaignWhyNow({ campaigns });

  const patch = (partial: Partial<CampaignDraftPayload>): void =>
    setDraft((prev) => ({ ...prev, ...partial }));

  const handleSeedPast = (past: PastCampaignSummary): void => {
    if (!orgUnderstanding) return;
    setIssues([]);
    patch(seedDraftFromPastCampaign(past, orgUnderstanding));
    setStage('compose');
  };

  const handleDraftWithPhil = (overrideMode?: CampaignMode): void => {
    if (!orgUnderstanding) return;
    setIssues([]);
    const activeMode = overrideMode ?? draft.campaignMode;
    const programName = programOptions.find((p) => p.id === draft.programId)?.name ?? null;
    clearDraftTimers();
    setDraftStep(1);
    setStage('drafting');

    if (onRequestDraft) {
      draftTimersRef.current = [
        window.setTimeout(() => setDraftStep(2), 600),
        window.setTimeout(() => setDraftStep(3), 1300),
        window.setTimeout(() => setDraftStep(4), 2100),
      ];
      const minDisplayDelay = new Promise<void>((resolve) => {
        draftTimersRef.current.push(window.setTimeout(resolve, 1800));
      });
      void Promise.all([
        onRequestDraft({
          mode: activeMode,
          campaignType: draft.campaignType,
          programId: draft.programId,
        }),
        minDisplayDelay,
      ]).then(([liveDraft]) => {
        clearDraftTimers();
        if (liveDraft && typeof liveDraft.name === 'string' && liveDraft.name.trim()) {
          patch({ ...liveDraft, campaignMode: activeMode, programId: draft.programId });
        } else {
          patch(
            draftCampaignFromUnderstanding(orgUnderstanding, {
              mode: activeMode,
              campaignType: draft.campaignType,
              programId: draft.programId,
              programName,
            }),
          );
        }
        setStage('compose');
        setDraftStep(0);
      });
      return;
    }

    draftTimersRef.current = [
      window.setTimeout(() => setDraftStep(2), 750),
      window.setTimeout(() => setDraftStep(3), 1550),
      window.setTimeout(() => setDraftStep(4), 2350),
      window.setTimeout(() => {
        patch(
          draftCampaignFromUnderstanding(orgUnderstanding, {
            mode: activeMode,
            campaignType: draft.campaignType,
            programId: draft.programId,
            programName,
          }),
        );
        setStage('compose');
        setDraftStep(0);
      }, 3200),
    ];
  };

  const handleContinueBlank = (overrideMode: CampaignMode): void => {
    setIssues([]);
    patch({ campaignMode: overrideMode, draftProvenance: null });
    setStage('compose');
  };

  const fieldError = (field: string): string | undefined =>
    issues.find((issue) => issue.field === field)?.message;

  const handlePrimary = async (): Promise<void> => {
    const result = CAMPAIGN_DRAFT_CONTRACT.validate(draft);
    // `in` narrowing, not the boolean discriminant: this repo compiles with
    // strictNullChecks off, where discriminated-union narrowing does not fire.
    if ('issues' in result) {
      setIssues(result.issues);
      setError(null);
      return;
    }
    setIssues([]);
    setError(null);
    setBusy(true);
    try {
      const outcome = await onSave(toSaveData(result.draft));
      // handleSaveCampaign reports its own refusals by returning, not throwing.
      const refused =
        outcome &&
        typeof outcome === 'object' &&
        (outcome as { success?: boolean }).success === false;
      if (!refused) onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save. Your changes are kept.');
    } finally {
      setBusy(false);
    }
  };

  // Name is the only hard requirement; the rest is what makes a campaign
  // askable. The public line only counts when the campaign is actually public.
  const completion = draftCompletion([
    { value: draft.name, required: true },
    { value: draft.impactStatement },
    { value: draft.description },
    { value: draft.campaignType },
    { value: draft.programId },
    { value: draft.goal },
    { value: draft.lineItems },
    { value: draft.startDate },
    { value: draft.endDate },
    { value: draft.campaignManager },
    { value: draft.teamAssignments },
    ...(draft.campaignMode !== 'goal' ? [{ value: draft.fundraisingLink }] : []),
    ...(draft.campaignMode !== 'fundraising' ? [{ value: draft.phases }] : []),
    ...(draft.showOnMap ? [{ value: draft.mapDescription, required: true }] : []),
  ]);

  const showIntentGate = stage === 'intent' && Boolean(orgUnderstanding) && !editing;
  const showDrafting = stage === 'drafting' && Boolean(orgUnderstanding) && !editing;

  return (
    <BlueprintSheet
      open={open}
      onClose={onClose}
      title={editing ? 'Edit campaign' : 'New campaign'}
      ariaLabel={editing ? 'Edit campaign' : 'Create a campaign'}
      accent={accent}
      whyNow={
        showIntentGate || showDrafting ? undefined : <WhyNowStrip facts={facts} accent={accent} />
      }
      composer={
        showDrafting && orgUnderstanding ? (
          <CampaignDraftingPanel org={orgUnderstanding} accent={accent} draftStep={draftStep} />
        ) : showIntentGate && orgUnderstanding ? (
          <CampaignIntentGate
            org={orgUnderstanding}
            accent={accent}
            mode={draft.campaignMode}
            selectedProgramId={draft.programId}
            programOptions={programOptions}
            onModeChange={(nextMode) => patch({ campaignMode: nextMode })}
            onProgramChange={(programId) => patch({ programId })}
            onContinueBlank={handleContinueBlank}
            onSeedPast={handleSeedPast}
          />
        ) : (
          <CampaignComposer
            draft={draft}
            accent={accent}
            scale={scale}
            teamMembers={teamMembers}
            programOptions={programOptions}
            orgUnderstanding={orgUnderstanding}
            onDraftWithPhil={() => handleDraftWithPhil()}
            onBackToIntent={orgUnderstanding && !editing ? () => setStage('intent') : undefined}
            patch={patch}
            fieldError={fieldError}
          />
        )
      }
      preview={
        showIntentGate && orgUnderstanding ? (
          <CampaignIntentSummaryCard
            org={orgUnderstanding}
            mode={draft.campaignMode}
            accent={accent}
          />
        ) : (
          <CampaignDraftPreview draft={draft} accent={accent} />
        )
      }
      primaryLabel={
        showDrafting
          ? 'Drafting with Phil...'
          : showIntentGate
            ? 'Draft with Phil'
            : editing
              ? 'Save changes'
              : 'Create campaign'
      }
      primaryDisabled={showDrafting}
      onPrimary={() => {
        if (showDrafting) return;
        if (showIntentGate) {
          handleDraftWithPhil(draft.campaignMode);
          return;
        }
        void handlePrimary();
      }}
      busy={busy || showDrafting}
      error={error}
      completion={showIntentGate ? 0.1 : showDrafting ? 0.45 : completion}
      data-testid="campaign-blueprint-sheet"
    />
  );
}
