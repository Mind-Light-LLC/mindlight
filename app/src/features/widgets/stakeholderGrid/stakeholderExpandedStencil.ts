/**
 * Adapts any Stakeholder Action Card (`StakeholderCardDefinition` + resolved data)
 * onto the V8 `action-queue` expanded stencil so Foundation, Corporate, Board,
 * Donor, and Beneficiary cards open in place on `ExpandedStencilSurface` with
 * zero legacy tab walls or internal engineering jargon.
 *
 * No `any`. No em dashes.
 */
import type { StakeholderCardDefinition } from '@api';
import type {
  ActionQueueModel,
  ExpandedAction,
  ExpandedCardStencil,
  ExpandedMetric,
  ExpandedStencilContext,
} from '../grid/stencils/expanded/expandedTypes';
import type { CardActionExecutionContext, CardActionSpec } from './cardActions/cardActionTypes';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';

const MAX_ROWS = 8;

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function isInternalTableIdentifier(text: string): boolean {
  return /^[a-z]+_[a-z0-9_]+$/.test(text.trim()) || text.includes('@api/');
}

function buildRowsFromData(
  data: StakeholderCardResolvedData | null,
  summaryOnly: boolean,
): ActionQueueModel['rows'] {
  if (!data || summaryOnly) return [];

  const rows: ActionQueueModel['rows'][number][] = [];
  const payload = data.stencilPayload;

  if (payload?.kind === 'actions') {
    for (const item of payload.items.slice(0, MAX_ROWS)) {
      rows.push({
        id: item.id,
        primary: item.title,
        secondary: item.detail ?? 'Pending review',
        chip: item.status?.label ?? 'Action',
        amount: '',
        actions: [],
      });
    }
  } else if (payload?.kind === 'checklist') {
    for (const item of payload.items.slice(0, MAX_ROWS)) {
      rows.push({
        id: item.id,
        primary: item.title,
        secondary: item.due ? `Due ${item.due}` : (item.detail ?? ''),
        chip:
          item.state === 'done'
            ? 'Done'
            : item.state === 'blocked'
              ? 'Blocked'
              : item.state === 'due'
                ? 'Due'
                : 'Open',
        amount: item.status?.label ?? '',
        actions: [],
      });
    }
  } else if (payload?.kind === 'feed') {
    for (const entry of payload.entries.slice(0, MAX_ROWS)) {
      rows.push({
        id: entry.id,
        primary: entry.title,
        secondary: entry.detail ?? entry.when,
        chip: entry.when,
        amount: entry.status?.label ?? '',
        actions: [],
      });
    }
  } else if (payload?.kind === 'pipeline') {
    for (const stage of payload.stages.slice(0, MAX_ROWS)) {
      rows.push({
        id: stage.id,
        primary: stage.label,
        secondary: stage.count === 1 ? '1 item' : `${stage.count} items`,
        chip: 'Stage',
        amount: stage.amount ?? String(stage.count),
        actions: [],
      });
    }
  } else if (payload?.kind === 'roster') {
    for (const member of payload.members.slice(0, MAX_ROWS)) {
      rows.push({
        id: member.id,
        primary: member.title,
        secondary: member.detail ?? member.kind ?? '',
        chip: member.status.label,
        amount: '',
        actions: [],
      });
    }
  }

  if (rows.length > 0) return rows;

  for (const [idx, field] of data.citation.fields.slice(0, MAX_ROWS).entries()) {
    if (field.label === 'Card') continue;
    if (isInternalTableIdentifier(field.label) || isInternalTableIdentifier(field.value)) continue;
    rows.push({
      id: `field-${idx}`,
      primary: field.label,
      secondary: cleanText(data.provenanceBadge || data.subline),
      chip: 'Verified',
      amount: field.value,
      actions: [],
    });
  }

  return rows;
}

export interface BuildStakeholderExpandedModelInput {
  readonly card: StakeholderCardDefinition;
  readonly data: StakeholderCardResolvedData | null;
  readonly context: ExpandedStencilContext;
  readonly domainActions: readonly CardActionSpec[];
  readonly labelContext: CardActionExecutionContext;
  readonly onTriggerAction: (action: CardActionSpec) => void;
  readonly onAskPhil: (card: StakeholderCardDefinition) => void;
}

/** Pure builder projecting a Stakeholder Action Card into an `ActionQueueModel`. */
export function buildStakeholderActionQueueModel(
  input: BuildStakeholderExpandedModelInput,
): ActionQueueModel {
  const { card, data, context, domainActions, labelContext, onTriggerAction, onAskPhil } = input;
  const summaryOnly = context.visibility === 'summary';

  const rawHeadline = data?.headlineValue?.trim() || 'Not recorded';
  const headline =
    !summaryOnly && data?.headlineUnit?.trim()
      ? `${rawHeadline} ${data.headlineUnit.trim()}`
      : rawHeadline;

  const statusPill = cleanText(data?.provenanceBadge || card.source) || 'Verified';
  const rows = buildRowsFromData(data, summaryOnly);

  const kpis: ExpandedMetric[] = [
    { label: 'Current', value: headline },
    { label: 'Source', value: cleanText(card.source) },
    { label: 'Verified rows', value: String(rows.length) },
  ];

  const headerActions: ExpandedAction[] = summaryOnly
    ? []
    : [
        ...domainActions.map((action) => ({
          id: action.id,
          label: action.buttonLabel(labelContext),
          tone: (action.variant === 'primary' ? 'primary' : 'outline') as ExpandedAction['tone'],
        })),
        {
          id: 'ask-phil',
          label: 'Ask Phil about this card',
          tone: 'outline',
        },
      ];

  const actionById = new Map(domainActions.map((action) => [action.id, action]));

  return {
    headline,
    statusPill,
    zeroLine: data?.errorMessage || card.emptyState.sentence,
    error: data?.errorMessage,
    kpis,
    rows,
    headerActions,
    handlers: {
      onAction: (event) => {
        if (summaryOnly) return;
        if (event.actionId === 'ask-phil') {
          onAskPhil(card);
          return;
        }
        const matched = actionById.get(event.actionId);
        if (matched) onTriggerAction(matched);
      },
    },
  };
}

export interface CreateStakeholderExpandedStencilInput {
  readonly card: StakeholderCardDefinition;
  readonly data: StakeholderCardResolvedData | null;
  readonly domainActions: readonly CardActionSpec[];
  readonly labelContext: CardActionExecutionContext;
  readonly onTriggerAction: (action: CardActionSpec) => void;
  readonly onAskPhil: (card: StakeholderCardDefinition) => void;
}

/** Build a V8 `ExpandedCardStencil` declaration for a Stakeholder Action Card. */
export function createStakeholderExpandedStencil(
  input: CreateStakeholderExpandedStencilInput,
): ExpandedCardStencil {
  return {
    kind: 'action-queue',
    shape: 'wide',
    useModel: (context) =>
      buildStakeholderActionQueueModel({
        card: input.card,
        data: input.data,
        context,
        domainActions: input.domainActions,
        labelContext: input.labelContext,
        onTriggerAction: input.onTriggerAction,
        onAskPhil: input.onAskPhil,
      }),
  };
}
