/**
 * Expanded stencil model and hook for `case` -> `creator-studio` (shape `wide`).
 */
import { useCallback, useState } from 'react';
import {
  clampStencilText,
  compactSlotMoney,
  type CreatorStudioModel,
  type ExpandedAction,
  type ExpandedActionEvent,
  type ExpandedChipEvent,
  type ExpandedStencilContext,
} from '@features/widgets';
import type { CampaignsPageData } from '../data/campaignsPageData';
import { useCampaignsPageData } from '../data/CampaignsPageDataProvider';
import {
  buildCaseForSupportDraft,
  readVerifiedMoneyFigures,
} from '../workbench/campaignWorkbenchDrafts';
import { openCampaignSidePortalDraft } from '../workbench/campaignSidePortalBridge';
import { resolveActiveBodyCampaign, useCampaignsCardHost } from './campaignsCardHost';
import { caseFace, SIGN_OFF_MISSING } from './caseFace';
import { CAMPAIGNS_FAILED, NO_CAMPAIGN, SUMMARY_LINE } from './faceModel';

const CASE_AUDIENCE_OPTIONS = [
  { id: 'major', label: 'Major donors' },
  { id: 'foundation', label: 'Foundations' },
  { id: 'board', label: 'Board & family' },
] as const;

const CASE_FOCUS_OPTIONS = [
  { id: 'full', label: 'Full case' },
  { id: 'why-now', label: 'Why now' },
  { id: 'needs', label: 'Funding needs' },
] as const;

export function buildCaseExpandedModel(
  data: CampaignsPageData,
  ctx: ExpandedStencilContext,
  selection: { audience: string; focus: string },
  handlers: CreatorStudioModel['handlers'],
): CreatorStudioModel {
  const summary = ctx.visibility === 'summary';
  const face = caseFace(data);
  const fields = [
    {
      id: 'audience',
      label: 'Audience',
      options: CASE_AUDIENCE_OPTIONS,
      activeId: selection.audience,
    },
    {
      id: 'focus',
      label: 'Focus',
      options: CASE_FOCUS_OPTIONS,
      activeId: selection.focus,
    },
  ];

  if (face.state === 'loading') {
    return {
      loading: true,
      fields,
      preview: { tag: 'Case draft', title: 'Loading', subtitle: 'Reading case draft.', facts: [] },
      actions: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }
  if (face.state === 'failed') {
    return {
      error: CAMPAIGNS_FAILED,
      fields,
      preview: { tag: 'Case draft', title: 'Unavailable', subtitle: face.sentence, facts: [] },
      actions: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }
  if (!data.campaign) {
    return {
      fields,
      preview: { tag: 'Case draft', title: 'No campaign', subtitle: NO_CAMPAIGN, facts: [] },
      actions: [],
      zeroLine: NO_CAMPAIGN,
      handlers,
    };
  }

  const figures = readVerifiedMoneyFigures(data);
  const raisedTotal =
    figures.received !== null && figures.promised !== null
      ? figures.received + figures.promised
      : null;
  const wordsLabel = face.state === 'ready' ? face.wordsLine : 'Not started';
  const savedLabel =
    face.state === 'ready' && face.savedLine ? face.savedLine : 'No saved draft yet.';
  const subtitle = summary ? `${wordsLabel}. ${SUMMARY_LINE}` : `${wordsLabel}. ${savedLabel}`;

  const actions: ExpandedAction[] = summary
    ? [{ id: 'open-raised', label: 'View raised totals', tone: 'outline' }]
    : [
        { id: 'open-editor', label: 'Open document editor', tone: 'primary' },
        {
          id: 'draft-with-phil',
          label: 'Draft with Phil',
          tone: 'outline',
          confirm: {
            prompt: `Draft a case for support for ${data.campaign.name} using verified campaign totals?`,
            confirmLabel: 'Draft with Phil',
          },
        },
        { id: 'open-raised', label: 'View totals', tone: 'quiet' },
      ];

  return {
    headline: face.state === 'ready' ? face.wordsLine : 'No draft yet',
    statusPill: face.state === 'ready' ? 'Saved draft' : 'Not started',
    fields,
    preview: {
      tag: data.campaign.status === 'active' ? 'Active case' : 'Draft case',
      title: summary ? 'Campaign case' : clampStencilText(data.campaign.name, 'rowTitle'),
      subtitle: clampStencilText(subtitle, 'calloutNote'),
      facts: [
        {
          label: 'Goal',
          value: data.campaign.goal ? compactSlotMoney(data.campaign.goal, 'header') : 'Not set',
        },
        {
          label: 'Raised',
          value: raisedTotal !== null ? compactSlotMoney(raisedTotal, 'header') : 'Unavailable',
        },
        { label: 'Draft length', value: wordsLabel },
        { label: 'Sign-off', value: summary ? 'Summary view' : 'Not tracked' },
      ],
    },
    actions,
    zeroLine: face.state === 'empty' ? face.sentence : SIGN_OFF_MISSING,
    handlers,
  };
}

export function useCaseExpandedModel(ctx: ExpandedStencilContext): CreatorStudioModel {
  const data = useCampaignsPageData();
  const host = useCampaignsCardHost();
  const [audience, setAudience] = useState('major');
  const [focus, setFocus] = useState('full');

  const onSelectChip = useCallback((event: ExpandedChipEvent) => {
    if (event.groupId === 'audience') setAudience(event.chipId);
    if (event.groupId === 'focus') setFocus(event.chipId);
  }, []);

  const onAction = useCallback(
    (event: ExpandedActionEvent) => {
      if (event.actionId === 'open-raised') {
        ctx.open('raised');
        return;
      }
      if (!data.campaign) return;
      if (event.actionId === 'open-editor' && host) {
        const { active } = resolveActiveBodyCampaign(data, host);
        if (active) {
          ctx.collapse();
          host.onOpenDocument(active);
        }
        return;
      }
      if (event.actionId === 'draft-with-phil') {
        const figures = readVerifiedMoneyFigures(data);
        const orgName =
          typeof host?.nonprofit?.name === 'string' && host.nonprofit.name.trim()
            ? host.nonprofit.name.trim()
            : 'your organization';
        openCampaignSidePortalDraft(
          buildCaseForSupportDraft({
            campaign: data.campaign,
            orgName,
            headline: `Case for ${data.campaign.name}`,
            pillarNote: `Focus: ${focus}. Audience: ${audience}.`,
            figures,
          }),
        );
      }
    },
    [audience, ctx, data, focus, host],
  );

  return buildCaseExpandedModel(data, ctx, { audience, focus }, { onSelectChip, onAction });
}
