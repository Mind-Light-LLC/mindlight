/**
 * Shared building blocks for the stakeholder card catalog: descriptor types,
 * backend lineage presets, canonical discipline metadata (actionId, authority,
 * in-place PDF/report specs, and relay target), and reusable cards.
 */

import type { DisciplineAuthority, RelayDestinationKind } from './disciplineSpecs';
import { buildSharedStakeholderCards } from './stakeholderCardSharedDefs';
import {
  STAKEHOLDER_CHART_VARIANTS,
  STAKEHOLDER_STENCIL_KINDS,
  type CardSizeSpan,
  type StakeholderChartVariant,
  type StakeholderStencilKind,
  type StakeholderStencilSpec,
  type WorkspaceStakeholderKind,
} from './types';

export type CatalogIconName =
  | 'LayoutDashboard'
  | 'DollarSign'
  | 'Heart'
  | 'Layers'
  | 'FileText'
  | 'Users'
  | 'ShieldCheck'
  | 'Calendar'
  | 'Globe'
  | 'Megaphone'
  | 'MessageCircle'
  | 'BarChart3'
  | 'Route'
  | 'Building2'
  | 'Zap'
  | 'KeyRound'
  | 'CreditCard'
  | 'Sparkles';

export interface StakeholderCardLineage {
  apiBarrel: string;
  edgeFunction: string | null;
  tables: readonly string[];
  rlsRule: string;
}

export interface StakeholderEmptyDoor {
  heading: string;
  sentence: string;
  actionLabel: string;
  /** `tab:<room>`, `settings:<panel>`, or `genesis:<describe|store|csv>`. */
  actionTarget: string;
}

export interface DisciplineCardMeta {
  /** Canonical specification action id (for example `foundations.drawdowns.verify`). */
  actionId?: string;
  /** Authority tier (`auto | approve | human_only`). Defaults to `auto`. */
  authority?: DisciplineAuthority;
  /** Canonical PDF or packet title rendered in the Side Portal `Report & PDF` tab. */
  documentTitle?: string;
  /** Highlighted clause, citation, or statutory check rendered inside the PDF preview. */
  documentClause?: string;
  /** Default cross-discipline relay destination in `Send & Publish`. */
  defaultRelayTarget?: RelayDestinationKind;
  /** Canonical stencil kind (and chart variant when `kind === 'chart'`) for this card. */
  stencil?: StakeholderStencilSpec;
}

export interface StakeholderCardDefinition extends DisciplineCardMeta {
  key: string;
  title: string;
  defaultSpan: CardSizeSpan;
  /** Plain-English provenance label rendered by `V8Source`. */
  source: string;
  lineage: StakeholderCardLineage;
  emptyState: StakeholderEmptyDoor;
}

export interface StakeholderRoomDefinition {
  key: string;
  label: string;
  iconName: CatalogIconName;
  railGroup: 'primary' | 'more';
  railOrder: number;
  cards: readonly StakeholderCardDefinition[];
}

export interface StakeholderCatalogEntry {
  kind: WorkspaceStakeholderKind;
  label: string;
  primaryRooms: readonly StakeholderRoomDefinition[];
  moreRooms: readonly StakeholderRoomDefinition[];
}

const NONPROFIT_RLS = 'Active team members of this nonprofit';
const PRINCIPAL_RLS = 'Active members of this stakeholder account';
const BILATERAL_RLS = 'Active members on both sides of an active workspace grant';
const SCOPE_RLS = 'Active members of the current workspace scope';
const HOUSEHOLD_RLS = 'Strictly household-private RLS (zero cross-household visibility)';
const AUDIT_RLS = 'Append-only audit log (protected against UPDATE and DELETE by RLS)';

export const L = {
  grants: {
    apiBarrel: '@api/grants',
    edgeFunction: 'grant-api',
    tables: ['nonprofit_grant_applications', 'grant_opportunities', 'nonprofit_grants'],
    rlsRule: NONPROFIT_RLS,
  },
  donors: {
    apiBarrel: '@api/donors',
    edgeFunction: 'outbound-approval',
    tables: ['donations', 'donor_profiles'],
    rlsRule: NONPROFIT_RLS,
  },
  finance: {
    apiBarrel: '@api/finance',
    edgeFunction: 'finance-orchestrator',
    tables: ['financial_transactions', 'nonprofit_grants', 'org_assertions'],
    rlsRule: NONPROFIT_RLS,
  },
  programs: {
    apiBarrel: '@api/programs',
    edgeFunction: null,
    tables: ['nonprofit_programs', 'program_enrollments'],
    rlsRule: NONPROFIT_RLS,
  },
  events: {
    apiBarrel: '@api/volunteers',
    edgeFunction: 'outbound-approval',
    tables: ['events', 'volunteer_hours', 'team_volunteer_shift_holds'],
    rlsRule: NONPROFIT_RLS,
  },
  compliance: {
    apiBarrel: '@api/approvals',
    edgeFunction: 'verify-organization',
    tables: ['org_assertions', 'governed_actions', 'phil_governance_events'],
    rlsRule: AUDIT_RLS,
  },
  approvals: {
    apiBarrel: '@api/approvals',
    edgeFunction: null,
    tables: ['governed_actions', 'phil_governance_events'],
    rlsRule: SCOPE_RLS,
  },
  auditLog: {
    apiBarrel: '@api/approvals',
    edgeFunction: null,
    tables: ['phil_governance_events', 'governed_actions'],
    rlsRule: AUDIT_RLS,
  },
  grants2way: {
    apiBarrel: '@api/stakeholderPrincipals',
    edgeFunction: null,
    tables: ['bilateral_workspace_grants', 'stakeholder_principals'],
    rlsRule: BILATERAL_RLS,
  },
  members: {
    apiBarrel: '@api/stakeholderPrincipals',
    edgeFunction: null,
    tables: ['principal_memberships', 'stakeholder_invite_links'],
    rlsRule: PRINCIPAL_RLS,
  },
  csr: {
    apiBarrel: '@api/clearinghouse',
    edgeFunction: 'clearinghouse-orchestrate',
    tables: ['corporate_csr_policies'],
    rlsRule: PRINCIPAL_RLS,
  },
  shifts: {
    apiBarrel: '@api/clearinghouse',
    edgeFunction: 'clearinghouse-orchestrate',
    tables: ['team_volunteer_shift_holds'],
    rlsRule: BILATERAL_RLS,
  },
  rfps: {
    apiBarrel: '@api/clearinghouse',
    edgeFunction: 'clearinghouse-orchestrate',
    tables: ['foundation_grant_rfps'],
    rlsRule: PRINCIPAL_RLS,
  },
  granteeRoom: {
    apiBarrel: '@api/clearinghouse',
    edgeFunction: 'clearinghouse-orchestrate',
    tables: ['bilateral_workspace_grants', 'org_assertions'],
    rlsRule: BILATERAL_RLS,
  },
  pass: {
    apiBarrel: '@api/clearinghouse',
    edgeFunction: 'clearinghouse-orchestrate',
    tables: ['beneficiary_pass_allowances'],
    rlsRule: BILATERAL_RLS,
  },
  household: {
    apiBarrel: '@api/clearinghouse',
    edgeFunction: 'wallet-pass',
    tables: ['beneficiary_pass_allowances', 'wallet_pass_devices'],
    rlsRule: HOUSEHOLD_RLS,
  },
  volunteer: {
    apiBarrel: '@api/volunteers',
    edgeFunction: null,
    tables: ['volunteer_hours'],
    rlsRule: SCOPE_RLS,
  },
  custom: {
    apiBarrel: '@api/stakeholderWorkspaces',
    edgeFunction: 'workspace-genesis',
    tables: ['stakeholder_custom_workspaces', 'stakeholder_store_rows'],
    rlsRule: SCOPE_RLS,
  },
} satisfies Record<string, StakeholderCardLineage>;

export function card(
  key: string,
  title: string,
  defaultSpan: CardSizeSpan,
  source: string,
  lineage: StakeholderCardLineage,
  door: [heading: string, sentence: string, actionLabel: string, actionTarget: string],
  meta?: DisciplineCardMeta,
): StakeholderCardDefinition {
  const [heading, sentence, actionLabel, actionTarget] = door;
  return {
    key,
    title,
    defaultSpan,
    source,
    lineage,
    emptyState: { heading, sentence, actionLabel, actionTarget },
    ...meta,
  };
}

export function room(
  key: string,
  label: string,
  iconName: CatalogIconName,
  railGroup: 'primary' | 'more',
  railOrder: number,
  cards: StakeholderCardDefinition[],
): StakeholderRoomDefinition {
  return { key, label, iconName, railGroup, railOrder, cards };
}

export function resolveCardAuthority(def: StakeholderCardDefinition): DisciplineAuthority {
  return def.authority ?? 'auto';
}

export function resolveCardDocumentSpec(
  def: StakeholderCardDefinition,
  orgName: string,
): { title: string; clause: string } {
  return {
    title: def.documentTitle ?? `${def.title} · ${orgName} Verified Packet.pdf`,
    clause:
      def.documentClause ??
      `${def.source}. Backed by ${def.lineage.tables.join(', ')} under ${def.lineage.rlsRule}.`,
  };
}

export function resolveCardDefaultRelay(
  kind: WorkspaceStakeholderKind,
  def: StakeholderCardDefinition,
): RelayDestinationKind {
  if (def.defaultRelayTarget) return def.defaultRelayTarget;
  if (kind === 'nonprofit') return 'foundation';
  return kind === 'donor' ? 'corporate' : 'nonprofit';
}

export function parseStencilSpec(raw: string): StakeholderStencilSpec {
  const trimmed = raw.trim();
  if (trimmed.startsWith('chart:')) {
    const variant = trimmed.slice('chart:'.length).trim();
    if ((STAKEHOLDER_CHART_VARIANTS as readonly string[]).includes(variant)) {
      return { kind: 'chart', variant: variant as StakeholderChartVariant };
    }
    return { kind: 'chart', variant: 'bars' };
  }
  if (trimmed !== 'chart' && (STAKEHOLDER_STENCIL_KINDS as readonly string[]).includes(trimmed)) {
    return { kind: trimmed as Exclude<StakeholderStencilKind, 'chart'> };
  }
  return { kind: 'figure' };
}

export function resolveCardStencil(
  def: Pick<StakeholderCardDefinition, 'stencil'>,
): StakeholderStencilSpec {
  return def.stencil ?? { kind: 'figure' };
}

export const { needsYou, customWorkspaces, people, connections } = buildSharedStakeholderCards(
  L,
  card,
);

export const ROOMS_SETTINGS = room('settings', 'Settings', 'KeyRound', 'more', 90, [people]);
