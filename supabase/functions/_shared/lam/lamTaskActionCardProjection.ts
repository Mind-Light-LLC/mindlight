/**
 * Deterministic server-side `TaskActionV1` -> `PhilV3Card` projector.
 *
 * The model emits only a typed LAM tool call; Edge deterministically projects it
 * into a bounded `PhilV3Card` (`form` | `draft` | `cta`) with human-readable
 * labels, inferred field types, `openTarget`, and citations. A staged edit to an
 * existing record also carries `data.change` (rows of `{ label, from, to }`, see
 * `lamChangeCard.ts`); its edited keys and any reserved `__` key stay off the fields.
 * No `any`, no em dashes.
 */

import { boundCard, CARD_CAPS, type PhilV3Card, type PhilV3CardField } from '../philV3/cards.io.ts';
import { isPhilV3Citation, type PhilV3Citation } from '../philV3/citation.ts';
import { getSurface } from '../platform/surfaceRegistry.ts';
import { buildChangeSet, changeFieldKeys } from './lamChangeCard.ts';
import { getToolDecl, type ProjectedCardKind } from './tools/mod.ts';
import type { TaskActionV1 } from './lamTaskActionTypes.ts';
import { isValidNavigateTarget } from './navigateModeKeys.ts';
import { TASK_ACTION_SCHEMA_VERSION } from './taskActionVersion.ts';

export type { ProjectedCardKind };
type MetaTuple = readonly [
  title: string,
  domain: string,
  openTarget: string,
  kind: ProjectedCardKind,
];

// prettier-ignore
const SETTINGS_ALIAS_MAP: Readonly<Record<string, string>> = {
  'settings:organization': 'settings:org-profile', 'settings:org-profile': 'settings:org-profile',
  'settings:giving': 'settings:giving', 'settings:integrations': 'settings:integrations',
  'settings:team': 'settings:team-permissions', 'settings:team-permissions': 'settings:team-permissions',
  'settings:billing': 'settings:billing', 'settings:notifications': 'settings:phil-ai',
  'settings:security': 'settings:security', 'settings:public-profile': 'settings:public-profile',
  'settings:skills': 'settings:skills', 'settings:export-reports': 'settings:export-reports',
  'settings:phil-ai': 'settings:phil-ai', 'settings:delete-account': 'settings:delete-account',
  'settings:verification': 'verification',
};

/** The card tuple a tool declares (`lam/tools/<area>.ts`), or undefined. */
function declaredMeta(target: string): MetaTuple | undefined {
  const decl = getToolDecl(target);
  if (!decl) return undefined;
  const { title, domain, openTarget, kind } = decl.card;
  return [title, domain, openTarget, kind];
}

const ACRONYMS: Readonly<Record<string, string>> = {
  id: 'ID',
  ein: 'EIN',
  url: 'URL',
  nofo: 'NOFO',
  loi: 'LOI',
  rsvp: 'RSVP',
  usd: 'USD',
  daf: 'DAF',
};

const slugify = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'action';

export function humanizeActionFieldKey(key: string): string {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!spaced) return 'Field';
  return spaced
    .split(/\s+/)
    .map((w) => ACRONYMS[w.toLowerCase()] ?? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

// prettier-ignore
function inferFieldType(key: string, value: unknown): 'text' | 'textarea' | 'number' | 'date' | 'checkbox' {
  if (typeof value === 'boolean') return 'checkbox';
  if (typeof value === 'number' && Number.isFinite(value)) return 'number';
  if (value === null && /(?:amount|budget|goal|price|cost|salary|count|limit|percent|pct|hours|year)$/i.test(key)) return 'number';
  if (/(?:_at|_on|date|deadline|due|start_date|end_date|close_date|received_date|txn_date)$/i.test(key) || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim()))) return 'date';
  if (/^(?:body|content|message|narrative|description|summary|notes|note|mission|proposal|request|reason|bio|agenda|letter|appeal)$/i.test(key) || (typeof value === 'string' && value.length > 100)) return 'textarea';
  return 'text';
}

// prettier-ignore
function coerceEditableFields(args: Record<string, unknown>, skip: readonly string[] = []): PhilV3CardField[] {
  const out: PhilV3CardField[] = [];
  for (const [key, raw] of Object.entries(args)) {
    if (!key || key === 'operation_key' || key.startsWith('__') || skip.includes(key) || out.length >= CARD_CAPS.maxFields) continue;
    if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean' || raw === null) {
      out.push({ key, label: humanizeActionFieldKey(key), type: inferFieldType(key, raw), value: raw });
    } else if (Array.isArray(raw)) {
      const joined = raw.filter((x) => typeof x === 'string' || typeof x === 'number').map(String).join(', ');
      if (joined) out.push({ key, label: humanizeActionFieldKey(key), type: joined.length > 100 ? 'textarea' : 'text', value: joined });
    }
  }
  return out;
}

function surfaceLabel(surfaceId: string): string {
  const entry = getSurface(surfaceId);
  if (!entry) return humanizeActionFieldKey(surfaceId.replace(':', ' '));
  if (entry.subTab === null) return entry.label;
  const parent = getSurface(entry.tab);
  return parent ? `${parent.label}, ${entry.label}` : entry.label;
}

export function resolveTaskActionOpenTarget(action: TaskActionV1): string {
  const target = action.target.trim();
  if (action.actionKind === 'navigate') {
    const mapped = SETTINGS_ALIAS_MAP[target.toLowerCase()] ?? target.toLowerCase();
    return isValidNavigateTarget(mapped) ? mapped : 'settings';
  }
  if (action.actionKind === 'open_modal' || action.actionKind === 'form_patch') {
    return target === 'program_work_builder' ? 'programs' : 'phil';
  }
  const known = declaredMeta(target);
  if (known && isValidNavigateTarget(known[2])) return known[2];
  if (/^create_bill_in_/.test(target)) return 'financials';
  if (/^(?:create_constituent|record_gift|create_opportunity)_in_/.test(target)) return 'donors';
  if (target.startsWith('grant')) return 'grants';
  if (target.startsWith('donor')) return 'donors';
  if (target.startsWith('financial') || target.startsWith('sid-')) return 'financials';
  if (target.startsWith('program') || target.startsWith('campaign')) return 'programs';
  if (target.startsWith('event')) return 'events';
  if (target.startsWith('team')) return 'team';
  return 'phil';
}

function groundingCitations(
  refs: Record<string, string | null | undefined> | undefined,
): PhilV3Citation[] {
  if (!refs) return [];
  const candidates: PhilV3Citation[] = [];
  if (refs.grantOpportunityId)
    candidates.push({ kind: 'opportunity', opportunityId: refs.grantOpportunityId });
  if (refs.programId) candidates.push({ kind: 'program', programId: refs.programId });
  if (refs.donationId) candidates.push({ kind: 'donation', donationId: refs.donationId });
  if (refs.transactionId)
    candidates.push({ kind: 'transaction', transactionId: refs.transactionId });
  if (refs.campaignId) candidates.push({ kind: 'campaign', campaignId: refs.campaignId });
  if (refs.eventId) candidates.push({ kind: 'event', eventId: refs.eventId });
  if (refs.applicationId)
    candidates.push({ kind: 'grant_application', applicationId: refs.applicationId });
  if (refs.fundId) candidates.push({ kind: 'fund', fundId: refs.fundId });
  return candidates.filter(isPhilV3Citation);
}

function resolveCardMeta(action: TaskActionV1, openTarget: string): MetaTuple {
  const target = action.target.trim();
  if (action.actionKind === 'navigate') {
    const domain = openTarget.startsWith('settings')
      ? 'settings'
      : (openTarget.split(':')[0] ?? 'workspace');
    return [`Open ${surfaceLabel(openTarget)}`, domain, openTarget, 'cta'];
  }
  if (action.actionKind === 'open_modal') {
    return [
      target === 'program_work_builder' ? 'Open Program Builder' : 'Open Intake Builder',
      openTarget,
      openTarget,
      'cta',
    ];
  }
  if (action.actionKind === 'form_patch') {
    return [
      target === 'program_work_builder' ? 'Update Program Draft Fields' : 'Update Intake Fields',
      openTarget,
      openTarget,
      'form',
    ];
  }
  const declared = declaredMeta(target);
  if (declared) return declared;
  if (/^[a-z0-9_]+_in_[a-z0-9_]+$/.test(target))
    return [humanizeActionFieldKey(target), 'connectors', openTarget, 'form'];
  return [
    humanizeActionFieldKey(target),
    openTarget,
    openTarget,
    action.risk === 'read_only' ? 'cta' : 'form',
  ];
}

/** The card kind a staged workspace preview projects to (thread 8). */
export const WORKSPACE_PREVIEW_CARD_KIND = 'workspace_preview' as const;

const asRecord = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/**
 * A `stage_workspace_create` draft that carries a `preview` (staged only with
 * `phil.workspace_preview` on) projects to a `workspace_preview` card: the whole
 * workspace before it exists. Structural by construction (no summary, no
 * pre-filled fields), so the preview rides in `data`. Null for every other action.
 */
function projectWorkspacePreviewCard(
  action: TaskActionV1,
  citations: readonly PhilV3Citation[] | undefined,
  cardOrdinal: number,
): PhilV3Card | null {
  const preview = asRecord(action.args.preview);
  if (action.target !== 'stage_workspace_create' || !preview) return null;
  const title =
    (typeof action.args.title === 'string' ? action.args.title.trim() : '') || 'Workspace';
  const sha = asRecord(action.args.provenance)?.proposalPromptSha256;
  const valid = (citations ?? []).filter(isPhilV3Citation);
  return boundCard({
    id: `lam-card-${cardOrdinal}-workspace-preview-${slugify(title)}`,
    kind: WORKSPACE_PREVIEW_CARD_KIND,
    title,
    actions: [action],
    data: {
      ...preview,
      title,
      actionKind: action.actionKind,
      target: action.target,
      domain: 'workspace',
      openTarget: 'programs',
      risk: action.risk,
      approveAction: 'workspace-agency-approve',
      proposalSha256: typeof sha === 'string' ? sha : null,
      primaryLabel: `Create ${title} workspace`,
      matchedTools: Array.isArray(action.args.matchedTools) ? action.args.matchedTools : [],
    },
    ...(valid.length > 0 ? { citations: valid } : {}),
  });
}

export function projectTaskActionToCard(
  action: TaskActionV1,
  citations?: readonly PhilV3Citation[],
  cardOrdinal = action.stepIndex,
): PhilV3Card {
  const previewCard = projectWorkspacePreviewCard(action, citations, cardOrdinal);
  if (previewCard) return previewCard;
  const openTarget = resolveTaskActionOpenTarget(action);
  const [title, domain, , kind] = resolveCardMeta(action, openTarget);
  const rawArgs =
    action.actionKind === 'form_patch' &&
    action.args.patch &&
    typeof action.args.patch === 'object' &&
    !Array.isArray(action.args.patch)
      ? (action.args.patch as Record<string, unknown>)
      : action.target === 'stage_monitor_commit' &&
          action.args.spec &&
          typeof action.args.spec === 'object' &&
          !Array.isArray(action.args.spec)
        ? { ...(action.args.spec as Record<string, unknown>), ...action.args }
        : action.args;

  const change =
    action.actionKind === 'assistant_action' ? buildChangeSet(action.target, rawArgs) : null;
  const fields =
    kind === 'cta' && action.actionKind === 'navigate'
      ? []
      : coerceEditableFields(rawArgs, change ? changeFieldKeys(action.target) : []);
  const primary: TaskActionV1 =
    action.actionKind === 'navigate' && action.target !== openTarget
      ? { ...action, target: openTarget }
      : action;
  const openLabel = `Open ${surfaceLabel(openTarget)}`;
  const actions: TaskActionV1[] =
    action.actionKind === 'navigate'
      ? [primary]
      : [
          primary,
          {
            taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
            stepIndex: primary.stepIndex + 1,
            intent: openLabel,
            actionKind: 'navigate',
            target: openTarget,
            args: { label: openLabel },
            risk: 'read_only',
          },
        ];

  const mergedCitations = [
    ...(citations ?? []).filter(isPhilV3Citation),
    ...groundingCitations(action.groundingRefs),
  ];
  const intentText = action.intent.trim().replace(/\.+$/, '');
  const summary = change
    ? `${intentText}. Review what changes below before approving.`
    : kind === 'form'
      ? `${intentText}. Review and edit the fields below before approving.`
      : kind === 'draft'
        ? `${intentText}. Review and edit this draft before use.`
        : `${intentText}.`;

  return boundCard({
    id: `lam-card-${cardOrdinal}-${slugify(action.actionKind)}-${slugify(action.target)}`,
    kind,
    title,
    summary,
    ...(fields.length > 0 ? { fields } : {}),
    actions,
    data: {
      actionKind: action.actionKind,
      target: primary.target,
      domain,
      openTarget,
      risk: action.risk,
      ...(change ? { change } : {}),
    },
    ...(mergedCitations.length > 0 ? { citations: mergedCitations } : {}),
  });
}

export function projectTaskActionsToCards(
  actions: readonly TaskActionV1[],
  citations?: readonly PhilV3Citation[],
): PhilV3Card[] {
  return actions
    .slice(0, CARD_CAPS.maxCards)
    .map((action, idx) => projectTaskActionToCard(action, citations, idx));
}
