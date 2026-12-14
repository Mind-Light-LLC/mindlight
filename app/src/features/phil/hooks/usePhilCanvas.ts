import { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { campaignsApi, eventsApi, programsApi } from '@api';
import type {
  CampaignLaunchDraft,
  PhilApprovalPacket,
  PhilCanvasContext,
  PhilCanvasEntity,
  PhilCommunicationBundle,
  PhilIntakeFormV1,
  PhilMessage,
  PhilExpenseRequestDraftV1,
  PhilProgramArtifactDraftV1,
  PhilTaskPlan,
  PhilVendorArtifactDraftV1,
  PhilVendorInvoiceDraftV1,
} from '../types';
import { derivePhilLastTurnArtifactSummary } from '../utils/philCanvasDerived';

/** Derived only in `readLatestCanvasState` — see `docs/engineering/PHIL_CANVAS.md`. */
type PhilCanvasState = {
  activeEntities: PhilCanvasEntity[];
  campaignDraft: CampaignLaunchDraft | null;
  communicationBundle: PhilCommunicationBundle | null;
  taskPlan: PhilTaskPlan | null;
  approvalPacket: PhilApprovalPacket | null;
  /** Latest domain intake card in the thread (may be a different turn than other artifacts). */
  intakeForm: PhilIntakeFormV1 | null;
  programArtifactDraft: PhilProgramArtifactDraftV1 | null;
  vendorArtifactDraft: PhilVendorArtifactDraftV1 | null;
  expenseRequestDraft: PhilExpenseRequestDraftV1 | null;
  vendorInvoiceDraft: PhilVendorInvoiceDraftV1 | null;
};

const normalizeText = (value: unknown) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ');

const dedupeById = (entities: PhilCanvasEntity[]) => {
  const seen = new Set<string>();
  return entities.filter((entity) => {
    const key = `${entity.kind}:${entity.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const sameStringList = (left: string[], right: string[]) =>
  left.length === right.length && left.every((value, index) => value === right[index]);

const mapCampaignEntity = (campaign: Record<string, unknown>): PhilCanvasEntity => ({
  id: normalizeText(campaign.id),
  kind: 'campaign',
  title: normalizeText(campaign.name) || 'Campaign',
  subtitle:
    typeof campaign.goal === 'number' || typeof campaign.goal_amount === 'number'
      ? `$${Number(campaign.goal || campaign.goal_amount || 0).toLocaleString()} goal`
      : normalizeText(campaign.description) || null,
  status: normalizeText(campaign.status) || null,
  source: 'workspace',
});

const mapProgramEntity = (program: Record<string, unknown>): PhilCanvasEntity => ({
  id: normalizeText(program.id),
  kind: 'program',
  title: normalizeText(program.name) || 'Program',
  subtitle: normalizeText(program.description || program.mission) || null,
  status: normalizeText(program.status) || null,
  source: 'workspace',
});

const mapEventEntity = (event: Record<string, unknown>): PhilCanvasEntity => ({
  id: normalizeText(event.id),
  kind: 'event',
  title: normalizeText(event.title) || 'Event',
  subtitle: normalizeText(event.event_date || event.start_date) || null,
  status: normalizeText(event.status) || null,
  source: 'workspace',
});

const readLatestCanvasState = (messages: PhilMessage[]): PhilCanvasState => {
  const rev = [...messages].reverse();
  const latest = rev.find(
    (message) =>
      message.role === 'assistant' &&
      (message.activeEntities?.length ||
        message.campaignDraft ||
        message.communicationBundle ||
        message.taskPlan ||
        message.approvalPacket),
  );
  // Legacy v2 structured artifacts (intake / program / vendor / expense / invoice)
  // have no v3 producer; the v3 mapper emits them as `cards`. They are always
  // null now, so old persisted v2 rows no longer surface a v2 artifact canvas.
  return {
    activeEntities: latest?.activeEntities || [],
    campaignDraft: (latest?.campaignDraft as CampaignLaunchDraft | null) || null,
    communicationBundle: (latest?.communicationBundle as PhilCommunicationBundle | null) || null,
    taskPlan: (latest?.taskPlan as PhilTaskPlan | null) || null,
    approvalPacket: (latest?.approvalPacket as PhilApprovalPacket | null) || null,
    intakeForm: null,
    programArtifactDraft: null,
    vendorArtifactDraft: null,
    expenseRequestDraft: null,
    vendorInvoiceDraft: null,
  };
};

export const usePhilCanvas = ({
  nonprofitId,
  activeConversationId,
  messages,
}: {
  nonprofitId?: string | null;
  activeConversationId?: string | null;
  messages: PhilMessage[];
}) => {
  const [workspaceEntities, setWorkspaceEntities] = useState<PhilCanvasEntity[]>([]);
  const [selection, setSelection] = useState<Required<PhilCanvasContext>>({
    activeCampaignId: null,
    activeProgramIds: [],
    activeEventIds: [],
    activeThreadEntityIds: [],
  });

  const canvasState = useMemo(() => readLatestCanvasState(messages), [messages]);

  const lastTurnArtifactSummary = useMemo(
    () => derivePhilLastTurnArtifactSummary(messages),
    [messages],
  );

  useEffect(() => {
    if (!nonprofitId) return undefined;
    let cancelled = false;

    const load = async () => {
      const [campaignsResult, programsResult, eventsResult] = await Promise.all([
        campaignsApi.listOrdered(nonprofitId),
        programsApi.list(nonprofitId),
        eventsApi.list(nonprofitId),
      ]);

      if (cancelled) return;

      const campaigns = (campaignsResult.data || []).slice(0, 6).map(mapCampaignEntity);
      const programs = (programsResult.data?.programs || programsResult.data || [])
        .slice(0, 6)
        .map(mapProgramEntity);
      const events = (eventsResult.data || []).slice(0, 6).map(mapEventEntity);
      setWorkspaceEntities(dedupeById([...campaigns, ...programs, ...events]));
    };

    load().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, activeConversationId]);

  useEffect(() => {
    startTransition(() => {
      const nextCampaignId = canvasState.campaignDraft?.id || null;
      const nextProgramIds = canvasState.activeEntities
        .filter((entity) => entity.kind === 'program')
        .map((entity) => entity.id);
      const nextEventIds = canvasState.activeEntities
        .filter((entity) => entity.kind === 'event')
        .map((entity) => entity.id);
      const nextThreadEntityIds = canvasState.activeEntities.map((entity) => entity.id);

      setSelection((current) => {
        const nextSelection = {
          activeCampaignId: nextCampaignId || current.activeCampaignId,
          activeProgramIds: nextProgramIds.length > 0 ? nextProgramIds : current.activeProgramIds,
          activeEventIds: nextEventIds.length > 0 ? nextEventIds : current.activeEventIds,
          activeThreadEntityIds: nextThreadEntityIds,
        };

        if (
          current.activeCampaignId === nextSelection.activeCampaignId &&
          sameStringList(current.activeProgramIds, nextSelection.activeProgramIds) &&
          sameStringList(current.activeEventIds, nextSelection.activeEventIds) &&
          sameStringList(current.activeThreadEntityIds, nextSelection.activeThreadEntityIds)
        ) {
          return current;
        }

        return nextSelection;
      });
    });
  }, [canvasState.activeEntities, canvasState.campaignDraft?.id]);

  useEffect(() => {
    if (!canvasState.campaignDraft?.id) return;
    setWorkspaceEntities((current) => {
      if (
        current.some(
          (entity) => entity.kind === 'campaign' && entity.id === canvasState.campaignDraft?.id,
        )
      ) {
        return current;
      }

      return dedupeById([
        mapCampaignEntity({
          id: canvasState.campaignDraft?.id,
          name: canvasState.campaignDraft?.name,
          goal: canvasState.campaignDraft?.goalAmount,
          status: canvasState.campaignDraft?.status,
          description: canvasState.campaignDraft?.summary,
        }),
        ...current,
      ]);
    });
  }, [canvasState.campaignDraft]);

  const onSelectEntity = useCallback((entity: PhilCanvasEntity) => {
    setSelection((current) => {
      if (entity.kind === 'campaign') {
        return { ...current, activeCampaignId: entity.id };
      }
      if (entity.kind === 'program') {
        const exists = current.activeProgramIds.includes(entity.id);
        return {
          ...current,
          activeProgramIds: exists
            ? current.activeProgramIds.filter((id) => id !== entity.id)
            : [...current.activeProgramIds, entity.id],
        };
      }
      const exists = current.activeEventIds.includes(entity.id);
      return {
        ...current,
        activeEventIds: exists
          ? current.activeEventIds.filter((id) => id !== entity.id)
          : [...current.activeEventIds, entity.id],
      };
    });
  }, []);

  /**
   * Entity chips below the transcript: only items Phil attached to this thread
   * (or an in-flight campaign draft). We intentionally do **not** prepend generic
   * workspace campaigns/programs/events — that read as “random” and unrelated to
   * the user’s prompt (e.g. website import vs. fundraising cards).
   */
  const dockEntities = useMemo(() => {
    const threadEntities = canvasState.activeEntities.map((entity) => ({
      ...entity,
      source: 'thread' as const,
    }));

    const draft = canvasState.campaignDraft;
    if (draft?.id) {
      const draftId = normalizeText(draft.id);
      const draftEntity: PhilCanvasEntity = {
        id: draftId,
        kind: 'campaign',
        title: normalizeText(draft.name) || 'Campaign',
        subtitle:
          typeof draft.goalAmount === 'number'
            ? `$${Number(draft.goalAmount).toLocaleString()} goal`
            : normalizeText(draft.summary) || null,
        status: normalizeText(draft.status) || null,
        source: 'thread',
      };
      const alreadyInThread = threadEntities.some(
        (entity) => entity.kind === 'campaign' && entity.id === draftId,
      );
      return dedupeById(alreadyInThread ? threadEntities : [draftEntity, ...threadEntities]).slice(
        0,
        12,
      );
    }

    return dedupeById(threadEntities).slice(0, 12);
  }, [canvasState.activeEntities, canvasState.campaignDraft]);

  const activeSelections = useMemo(() => {
    const ids = new Set([
      ...(selection.activeCampaignId ? [selection.activeCampaignId] : []),
      ...selection.activeProgramIds,
      ...selection.activeEventIds,
    ]);
    return dedupeById(
      [...dockEntities, ...workspaceEntities]
        .filter((entity) => ids.has(entity.id))
        .map((entity) => ({ ...entity, isActive: true })),
    );
  }, [dockEntities, selection, workspaceEntities]);

  const canvasContext = useMemo(
    () => ({
      activeCampaignId: selection.activeCampaignId,
      activeProgramIds: selection.activeProgramIds,
      activeEventIds: selection.activeEventIds,
      activeThreadEntityIds: selection.activeThreadEntityIds,
    }),
    [selection],
  );

  return {
    canvasContext,
    canvasState,
    dockEntities,
    activeSelections,
    onSelectEntity,
    lastTurnArtifactSummary,
  };
};
