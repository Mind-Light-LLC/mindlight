/**
 * Dual-runtime entity and action contract primitives for Mind Light.
 *
 * Shared across the web application and Deno Edge functions with zero external
 * dependencies. Every relative import inside packages/contracts carries an
 * explicit .ts extension, and comments never contain quoted relative paths.
 */

export type EntityFieldKind =
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'timestamp'
  | 'uuid'
  | 'enum'
  | 'json'
  | 'currency_cents';

export interface EntityFieldSpec<TKey extends string = string> {
  readonly key: TKey;
  readonly label: string;
  readonly kind: EntityFieldKind;
  readonly required?: boolean;
  readonly nullable?: boolean;
  readonly mutable?: boolean;
  readonly confidential?: boolean;
  readonly provenanceTracked?: boolean;
  readonly options?: readonly string[];
  readonly column?: string;
  readonly description?: string;
}

export interface EntityContractSpec<
  TName extends string = string,
  TField extends EntityFieldSpec = EntityFieldSpec,
> {
  readonly entity: TName;
  readonly domain: string;
  readonly table: string;
  readonly primaryKey?: string;
  readonly tenantScoped?: boolean;
  readonly fields: readonly TField[];
  readonly description?: string;
}

/**
 * Seniority floor for staging an action (0 = executive director or founder,
 * 4 = general staff, 'unrestricted' = no role-tier floor).
 */
export type ActionStageTier = 0 | 1 | 2 | 3 | 4 | 'unrestricted';

export type ActionRiskClass = 'read_only' | 'draft' | 'commits_on_approve';

export type ActionAutonomyLevel = 'suggest' | 'approve' | 'auto' | 'confirm';

export type ActionExecutionRuntime = 'client' | 'edge' | 'dual';

export interface ActionFieldSpec<TKey extends string = string> {
  readonly key: TKey;
  readonly label: string;
  readonly kind: EntityFieldKind;
  readonly required?: boolean;
  readonly nullable?: boolean;
  readonly options?: readonly string[];
  readonly column?: string;
  readonly description?: string;
}

export interface PhilActionContractSpec<
  TName extends string = string,
  TField extends ActionFieldSpec = ActionFieldSpec,
> {
  readonly name: TName;
  readonly title: string;
  readonly domain: string;
  readonly entity?: string;
  readonly openTarget?: string;
  readonly runtime?: ActionExecutionRuntime;
  readonly risk?: ActionRiskClass;
  readonly stageTier?: ActionStageTier;
  readonly autonomyLevel?: ActionAutonomyLevel;
  readonly featureCapability?: string;
  readonly fields: readonly TField[];
  readonly keywords?: readonly string[];
  readonly description?: string;
}

const VALID_FIELD_KINDS: ReadonlySet<EntityFieldKind> = new Set<EntityFieldKind>([
  'string',
  'number',
  'boolean',
  'date',
  'timestamp',
  'uuid',
  'enum',
  'json',
  'currency_cents',
]);

const VALID_STAGE_TIERS: ReadonlySet<ActionStageTier> = new Set<ActionStageTier>([
  0,
  1,
  2,
  3,
  4,
  'unrestricted',
]);

function requireNonEmpty(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`Contract ${label} must be a non-empty string.`);
  }
  return trimmed;
}

function validateAndFreezeFields<
  TField extends {
    readonly key: string;
    readonly label: string;
    readonly kind: EntityFieldKind;
    readonly options?: readonly string[];
  },
>(fields: readonly TField[], ownerLabel: string): readonly TField[] {
  const seen = new Set<string>();
  const normalized: TField[] = [];

  for (const field of fields) {
    const key = requireNonEmpty(field.key, `${ownerLabel} field key`);
    const label = requireNonEmpty(field.label, `${ownerLabel} field "${key}" label`);
    if (!VALID_FIELD_KINDS.has(field.kind)) {
      throw new Error(
        `Contract ${ownerLabel} field "${key}" has unsupported kind "${String(field.kind)}".`,
      );
    }
    if (seen.has(key)) {
      throw new Error(`Contract ${ownerLabel} declares duplicate field key "${key}".`);
    }
    seen.add(key);

    let frozenOptions: readonly string[] | undefined;
    if (field.options !== undefined) {
      const cleaned = field.options.map((opt) => opt.trim()).filter((opt) => opt.length > 0);
      frozenOptions = Object.freeze(cleaned);
    }
    if (field.kind === 'enum' && (!frozenOptions || frozenOptions.length === 0)) {
      throw new Error(`Contract ${ownerLabel} enum field "${key}" requires non-empty options.`);
    }

    const nextField: TField = Object.freeze({
      ...field,
      key,
      label,
      ...(frozenOptions !== undefined ? { options: frozenOptions } : {}),
    });
    normalized.push(nextField);
  }

  return Object.freeze(normalized);
}

/**
 * Define and validate an immutable dual-runtime entity contract specification.
 */
export function defineEntityContract<
  const TName extends string,
  const TField extends EntityFieldSpec,
>(spec: EntityContractSpec<TName, TField>): Readonly<EntityContractSpec<TName, TField>> {
  const entity = requireNonEmpty(spec.entity, 'entity') as TName;
  const domain = requireNonEmpty(spec.domain, `entity "${entity}" domain`);
  const table = requireNonEmpty(spec.table, `entity "${entity}" table`);
  const primaryKey =
    spec.primaryKey !== undefined
      ? requireNonEmpty(spec.primaryKey, `entity "${entity}" primaryKey`)
      : 'id';
  const tenantScoped = spec.tenantScoped ?? true;
  const fields = validateAndFreezeFields(spec.fields, `entity "${entity}"`);

  return Object.freeze({
    ...spec,
    entity,
    domain,
    table,
    primaryKey,
    tenantScoped,
    fields,
  });
}

/**
 * Define and validate an immutable dual-runtime governed action contract specification.
 * Defaults fail closed: edge runtime, commits_on_approve risk, stageTier 0, approve autonomy.
 */
export function defineActionContract<
  const TName extends string,
  const TField extends ActionFieldSpec,
>(spec: PhilActionContractSpec<TName, TField>): Readonly<PhilActionContractSpec<TName, TField>> {
  const name = requireNonEmpty(spec.name, 'action name') as TName;
  const title = requireNonEmpty(spec.title, `action "${name}" title`);
  const domain = requireNonEmpty(spec.domain, `action "${name}" domain`);
  const stageTier: ActionStageTier = spec.stageTier ?? 0;

  if (!VALID_STAGE_TIERS.has(stageTier)) {
    throw new Error(`Contract action "${name}" has invalid stageTier "${String(stageTier)}".`);
  }

  const runtime: ActionExecutionRuntime = spec.runtime ?? 'edge';
  const risk: ActionRiskClass = spec.risk ?? 'commits_on_approve';
  const autonomyLevel: ActionAutonomyLevel = spec.autonomyLevel ?? 'approve';
  const fields = validateAndFreezeFields(spec.fields, `action "${name}"`);
  const keywords =
    spec.keywords !== undefined
      ? Object.freeze(spec.keywords.map((kw) => kw.trim()).filter((kw) => kw.length > 0))
      : undefined;

  return Object.freeze({
    ...spec,
    name,
    title,
    domain,
    runtime,
    risk,
    stageTier,
    autonomyLevel,
    fields,
    ...(keywords !== undefined ? { keywords } : {}),
  });
}
