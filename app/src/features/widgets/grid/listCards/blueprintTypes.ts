/**
 * Shared types for workspace blueprint packs (Workspace Genesis).
 * Exported through `@features/widgets` so dashboard, programs, phil, and
 * design-previews share a single contract.
 */
import type { LayoutSeed } from '../cardLayout';
import type { CardGroup } from '../gridTypes';
import type { EvaluatedViewModel } from '../viewEvaluator';

export const BLUEPRINT_FACES = [
  'funnel',
  'battery',
  'cantshow',
  'table',
  'bars',
  'gantt',
  'meters',
  'rings',
  'area',
  'sankey',
] as const;
export type BlueprintFace = (typeof BLUEPRINT_FACES)[number];

export const BLUEPRINT_FIELD_KINDS = [
  'text',
  'long_text',
  'number',
  'date',
  'phone',
  'enum',
  'link',
  'boolean',
  'money_cents',
] as const;
export type BlueprintFieldKind = (typeof BLUEPRINT_FIELD_KINDS)[number];

export const BLUEPRINT_SENSITIVITIES = [
  'everyone',
  'staff',
  'program_staff',
  'leads_only',
  'all_allowed',
  'staff_and_up',
  'directors_and_up',
  'leadership_only',
] as const;
export type BlueprintFieldSensitivity = (typeof BLUEPRINT_SENSITIVITIES)[number];

export const BLUEPRINT_SOURCE_KINDS = ['existing', 'list', 'none'] as const;
export type BlueprintSourceKind = (typeof BLUEPRINT_SOURCE_KINDS)[number];

export const BLUEPRINT_OUTCOMES = ['card', 'needs_data'] as const;
export type BlueprintCardOutcome = (typeof BLUEPRINT_OUTCOMES)[number];

export interface BlueprintOrg {
  readonly name: string;
  readonly city?: string | null;
  readonly category?: string | null;
}

export interface BlueprintWorkspaceMeta {
  readonly name: string;
  readonly subtitle: string;
  readonly intro: string;
  readonly iconId: string;
  readonly colorId: string;
  readonly phil_placeholder?: string | null;
}

export interface BlueprintListField {
  readonly key: string;
  readonly label: string;
  readonly kind: BlueprintFieldKind;
  readonly sensitivity: BlueprintFieldSensitivity;
  readonly lockLabel?: string | null;
  readonly options?: readonly string[];
}

export interface BlueprintListSpec {
  readonly key: string;
  readonly label: string;
  readonly importedFrom?: string | null;
  readonly rowCount?: number | null;
  readonly fields: readonly BlueprintListField[];
}

export interface BlueprintGridSpan {
  readonly cols: number;
  readonly rows: number;
}

export interface BlueprintCardSource {
  readonly kind: BlueprintSourceKind;
  readonly dataset?: string | null;
  readonly listKey?: string | null;
  readonly label: string;
}

export interface BlueprintLegendEntry {
  readonly label: string;
  readonly total?: number | null;
  readonly series?: string | null;
}

export interface BlueprintCardSpec {
  readonly key: string;
  readonly title: string;
  readonly group: CardGroup;
  readonly hasSummaryFace: boolean;
  readonly grid: BlueprintGridSpan;
  readonly face: BlueprintFace;
  readonly source: BlueprintCardSource;
  readonly icon?: string | null;
  readonly headline?: string | null;
  readonly sub?: string | null;
  readonly columns?: readonly string[];
  readonly rows?: readonly Record<string, unknown>[];
  readonly lockPill?: string | null;
  readonly actions?: readonly string[];
  readonly footnote?: string | null;
  readonly pill?: string | null;
  readonly axis?: readonly string[];
  readonly legend?: readonly BlueprintLegendEntry[];
  readonly lookedIn?: readonly string[];
  readonly outcome?: BlueprintCardOutcome;
}

export interface WorkspaceBlueprint {
  readonly id: string;
  readonly org?: BlueprintOrg | null;
  readonly workspace: BlueprintWorkspaceMeta;
  readonly lists: readonly BlueprintListSpec[];
  readonly cards: readonly BlueprintCardSpec[];
}

export interface WorkspacePackStarterPlan {
  readonly seeds: readonly LayoutSeed[];
  readonly recommended: readonly never[];
  readonly subtitle: string;
  readonly briefSentence: string;
}

export type BlueprintModelMapper = (
  card: BlueprintCardSpec,
  blueprint: WorkspaceBlueprint,
) => EvaluatedViewModel | undefined;
