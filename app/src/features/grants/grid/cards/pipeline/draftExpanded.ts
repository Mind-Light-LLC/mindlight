/**
 * Expanded `creator-studio` model for the "Application in progress" card (`draft`).
 * Lets operators pick an active draft, switch canonical narrative sections, update
 * section status via `grantsApi.updateApplication`, route a draft for leadership
 * sign-off (with human confirmation), or stream grounded narrative sections in the
 * Side Portal. When no draft is active, lets operators start a new grant draft or
 * launch Phil discovery. No em dashes.
 */
import { useMemo, useState } from 'react';
import { grantsApi } from '@api';
import {
  compactSlotMoney,
  type CreatorStudioModel,
  type ExpandedAction,
  type ExpandedStencilContext,
} from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useGrantsOpenLink } from '../../openLink';
import { openPhilGrantDiscovery } from '../../../workspace-v2/openPhilGrantDiscovery';
import {
  applicationFunder,
  applicationTitle,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import { resolveApplicationDeadline } from '../../../workspace-v2/portfolio/deadlineModel';
import { openGrantSidePortalDraft } from '../../workbench/grantSidePortalBridge';
import {
  CANONICAL_SECTIONS,
  SECTION_STATUS_LABELS,
  buildSectionPortalDraft,
  countSectionWords,
  hydrateSectionState,
  readRawAnswersMap,
  type SectionStatus,
} from '../../workbench/workbenchModels';
import { pickDraft } from './draftFace';
import { isInProgress } from './pipelineModel';

const SECTION_STATUS_OPTIONS: readonly { id: SectionStatus; label: string }[] = [
  { id: 'not_started', label: 'Not started' },
  { id: 'drafting', label: 'Drafting' },
  { id: 'in_review', label: 'In review' },
  { id: 'done', label: 'Complete' },
];

const STARTER_TRACKS = [
  { id: 'general', label: 'General operating' },
  { id: 'program', label: 'Program grant' },
  { id: 'capacity', label: 'Capacity building' },
] as const;

export function useDraftExpandedModel(ctx: ExpandedStencilContext): CreatorStudioModel {
  const data = useGrantsPageData();
  const link = useGrantsOpenLink();
  const summaryOnly = ctx.visibility === 'summary';
  const now = useMemo(() => new Date(), []);

  const inProgress = useMemo(() => data.applications.filter(isInProgress), [data.applications]);
  const defaultPick = useMemo(
    () => pickDraft(data.applications, link)?.applicationId ?? inProgress[0]?.id ?? null,
    [data.applications, inProgress, link],
  );

  const [selectedAppId, setSelectedAppId] = useState<string | null>(defaultPick);
  const [sectionKey, setSectionKey] = useState<string>(() => {
    const initial = ctx.initialFilter?.item;
    if (initial && CANONICAL_SECTIONS.some((sec) => sec.key === initial)) return initial;
    return CANONICAL_SECTIONS[0].key;
  });
  const [statusOverrides, setStatusOverrides] = useState<Record<string, SectionStatus>>({});
  const [starterTrack, setStarterTrack] = useState<string>('program');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentForSignOff, setSentForSignOff] = useState<Record<string, boolean>>({});

  const activeApp = useMemo(() => {
    const id = selectedAppId ?? defaultPick;
    return data.applications.find((row) => row.id === id) ?? inProgress[0] ?? null;
  }, [data.applications, defaultPick, inProgress, selectedAppId]);

  const activeSpec =
    CANONICAL_SECTIONS.find((sec) => sec.key === sectionKey) ?? CANONICAL_SECTIONS[0];

  const rawMap = useMemo(
    () => readRawAnswersMap(activeApp ? (activeApp as { answers?: unknown }).answers : null),
    [activeApp],
  );
  const hydrated = useMemo(() => hydrateSectionState(rawMap, activeSpec), [activeSpec, rawMap]);
  const overrideKey = activeApp ? `${activeApp.id}:${activeSpec.key}` : activeSpec.key;
  const currentStatus: SectionStatus = statusOverrides[overrideKey] ?? hydrated.status;

  const currentLibrary = data.library.current;
  const libraryLabels = useMemo(
    () => currentLibrary.slice(0, 3).map((entry) => entry.label),
    [currentLibrary],
  );

  if (!activeApp) {
    const trackLabel = STARTER_TRACKS.find((t) => t.id === starterTrack)?.label ?? 'Program grant';
    return {
      headline: '0 active',
      statusPill: 'Ready to start',
      loading: data.reads.applications.state === 'loading',
      error:
        errorMsg ??
        (data.reads.applications.state === 'failed'
          ? (data.reads.applications.error ?? 'Could not load your applications.')
          : undefined),
      zeroLine: 'No grant application in progress yet.',
      fields: [
        {
          id: 'track',
          label: 'Grant type',
          activeId: starterTrack,
          options: STARTER_TRACKS.map((t) => ({ id: t.id, label: t.label })),
        },
      ],
      preview: {
        tag: 'New application',
        title: `${trackLabel} draft`,
        subtitle:
          'Start from a saved match or let Phil find aligned California and national funders.',
        facts: [
          { label: 'Answer Library', value: `${data.library.current.length} reusable` },
          { label: 'Saved applications', value: String(data.applications.length) },
        ],
      },
      actions: [
        { id: 'find-grants', label: 'Find grants', tone: 'primary' },
        ...(data.applications.length > 0
          ? [{ id: 'open-pipeline', label: 'All applications', tone: 'outline' as const }]
          : []),
      ],
      handlers: {
        onSelectChip: ({ groupId, chipId }) => {
          if (groupId === 'track') setStarterTrack(chipId);
        },
        onAction: ({ actionId }) => {
          if (actionId === 'find-grants') {
            openPhilGrantDiscovery({ nonprofitName: null });
          } else if (actionId === 'open-pipeline') {
            ctx.open('applications');
          }
        },
      },
    };
  }

  const appTitle = summaryOnly ? 'Application in progress' : applicationTitle(activeApp);
  const funder = summaryOnly ? 'Funder on record' : applicationFunder(activeApp);
  const deadline = resolveApplicationDeadline(activeApp, now);
  const words = countSectionWords(hydrated.content);
  const askLabel =
    typeof activeApp.amount_requested === 'number' && activeApp.amount_requested > 0
      ? compactSlotMoney(activeApp.amount_requested, 'header')
      : 'Amount TBD';

  const appChoices = (inProgress.length > 0 ? inProgress : [activeApp]).slice(0, 5);
  const previewSubtitle = summaryOnly
    ? activeSpec.guidance
    : hydrated.content.trim().length > 0
      ? hydrated.content.trim().slice(0, 140)
      : activeSpec.guidance;

  const actions: ExpandedAction[] = [];
  if (!summaryOnly) {
    actions.push({ id: 'stream-section', label: 'Draft with Phil', tone: 'primary' });
  }
  if (!ctx.readOnlyActor) {
    actions.push({ id: 'save-status', label: 'Save section status', tone: 'outline' });
    if (sentForSignOff[activeApp.id]) {
      actions.push({ id: 'sent-done', label: 'Sent for sign-off', tone: 'done', disabled: true });
    } else {
      actions.push({
        id: 'send-for-signoff',
        label: 'Send for sign-off',
        tone: 'outline',
        confirm: {
          prompt: `Mark "${appTitle}" ready for leadership sign-off?`,
          confirmLabel: 'Send for sign-off',
        },
      });
    }
  }

  return {
    headline: `${words} words`,
    statusPill: SECTION_STATUS_LABELS[currentStatus],
    loading: data.reads.applications.state === 'loading',
    error:
      errorMsg ??
      (data.reads.applications.state === 'failed'
        ? (data.reads.applications.error ?? 'Could not load this application.')
        : undefined),
    zeroLine: 'No grant application in progress yet.',
    headerActions: [
      ...(!summaryOnly
        ? [
            {
              id: 'open-grant-workspace',
              label: 'Open grant workspace',
              tone: 'outline' as const,
            },
          ]
        : []),
      { id: 'open-pipeline', label: 'All applications', tone: 'quiet' },
    ],
    fields: [
      {
        id: 'application',
        label: 'Application',
        activeId: activeApp.id,
        options: appChoices.map((row, idx) => ({
          id: row.id,
          label: summaryOnly ? `Draft ${idx + 1}` : applicationTitle(row),
        })),
      },
      {
        id: 'section',
        label: 'Narrative section',
        activeId: activeSpec.key,
        options: CANONICAL_SECTIONS.map((sec) => ({ id: sec.key, label: sec.title })),
      },
      {
        id: 'status',
        label: 'Section status',
        activeId: currentStatus,
        options: SECTION_STATUS_OPTIONS.map((opt) => ({ id: opt.id, label: opt.label })),
      },
    ],
    preview: {
      tag: SECTION_STATUS_LABELS[currentStatus],
      title: `${activeSpec.title} · ${appTitle}`,
      subtitle: previewSubtitle,
      facts: [
        { label: 'Funder', value: funder },
        { label: 'Deadline', value: deadline.none ? 'No date set' : deadline.label },
        { label: 'Ask', value: askLabel },
        { label: 'Library', value: `${data.library.current.length} reusable` },
      ],
    },
    actions,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'application') setSelectedAppId(chipId);
        else if (groupId === 'section') setSectionKey(chipId);
        else if (groupId === 'status') {
          setStatusOverrides((prev) => ({
            ...prev,
            [overrideKey]: chipId as SectionStatus,
          }));
        }
      },
      onAction: async ({ actionId }) => {
        if (actionId === 'open-grant-workspace' && !summaryOnly) {
          ctx.collapse();
          link.onOpenGrant(activeApp.id, 'draft');
          return;
        }
        if (actionId === 'open-pipeline') {
          ctx.open('applications');
          return;
        }
        if (actionId === 'stream-section' && !summaryOnly) {
          openGrantSidePortalDraft(
            buildSectionPortalDraft(activeApp, activeSpec, hydrated.content, libraryLabels),
            ctx.collapse,
          );
          return;
        }
        if (actionId === 'save-status' && !ctx.readOnlyActor) {
          setErrorMsg(null);
          try {
            const nextMap = {
              ...rawMap,
              [hydrated.sourceKey]: {
                title: activeSpec.title,
                content: hydrated.content,
                status: currentStatus,
              },
            };
            const res = await grantsApi.updateApplication(activeApp.id, { answers: nextMap });
            if (res.error) throw new Error(String(res.error.message ?? 'Could not save section'));
            data.retry();
            ctx.onDataMutated?.(['draft', 'applications']);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Could not save section status.');
          }
          return;
        }
        if (actionId === 'send-for-signoff' && !ctx.readOnlyActor) {
          setErrorMsg(null);
          try {
            const res = await grantsApi.updateApplication(activeApp.id, {
              status: 'in_review',
              phil_drafted_at: new Date().toISOString(),
            });
            if (res.error) throw new Error(String(res.error.message ?? 'Could not route draft'));
            setSentForSignOff((prev) => ({ ...prev, [activeApp.id]: true }));
            data.retry();
            ctx.onDataMutated?.(['draft', 'approvals', 'applications']);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Could not send for sign-off.');
          }
        }
      },
    },
  };
}
