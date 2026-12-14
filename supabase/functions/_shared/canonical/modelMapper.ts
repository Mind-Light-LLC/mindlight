import {
  canonicalObject,
  fieldsOf,
  requiredFields,
  type CanonicalField,
  type CanonicalObjectName,
} from './objects.ts';
import {
  matchHeader,
  normalizeHeader,
  type ConnectorProfile,
  type FieldMapping,
  type ObjectMapping,
  type Transform,
} from './profile.ts';
import {
  runIntake,
  type IntakePlan,
  type IntakeResult,
  type PlannedField,
  type PlannedObject,
  type SourceRow,
} from './intake.ts';

/**
 * Model-assisted column mapping for the Nonprofit Canonical Model (NCM).
 *
 * When a tabular export or API payload does not match one of the authored
 * profiles in `ALL_PROFILES`, the model inspects the column headers (and a few
 * sample rows) and proposes a declarative `ModelProfileProposal`.
 *
 * Three invariants keep this safe and deterministic:
 *   1. The model proposes SCHEMA MAPPINGS (which source header maps to which
 *      canonical field), never row values or custom code.
 *   2. Deterministic cell transforms (`money`, `date`, `number`, `boolean`,
 *      `enum`, `name_part`, `trim`) are derived from the NCM field specification
 *      and executed by `applyTransforms` in `transform.ts`.
 *   3. Every field in a model-proposed plan carries `origin: 'inferred'` and
 *      `requiresHumanConfirmation: true` so nothing persists without a human
 *      reviewing and confirming the `IntakePlan`.
 */

export interface ModelFieldProposal {
  /** Target canonical field name on the object. */
  to: string;
  /** Source column header from the file, or omitted when `default` is used. */
  from?: string;
  /** Disambiguate DD/MM/YYYY vs MM/DD/YYYY for date fields. */
  dayFirst?: boolean;
  /** Optional mapping from source enum strings (lowercased) to canonical enum values. */
  enumValues?: Record<string, string>;
  /** Optional split of a combined full-name column into first or last name. */
  namePart?: 'first' | 'last';
  /** Fixed value when the export implies a constant (e.g. kind = 'grant'). */
  default?: string | number | boolean;
  /** Short plain-language note explaining why the model matched this header. */
  rationale?: string;
}

export interface ModelObjectProposal {
  object: CanonicalObjectName;
  /** Optional source header holding the record's external ID. */
  externalIdFrom?: string;
  fields: readonly ModelFieldProposal[];
}

export interface ModelProfileProposal {
  /** Slug identifying the source system or custom export (e.g. 'custom_csv'). */
  connector: string;
  /** Human-readable name of the export (e.g. 'Annual Gala Donor Export'). */
  exportName: string;
  objects: readonly ModelObjectProposal[];
  /** Plain-language limitations noted by the model for human review. */
  knownGaps?: readonly string[];
}

export interface ModelProposalIssue {
  object: string;
  field?: string;
  reason: string;
}

export interface CompiledModelProfileResult {
  ok: boolean;
  requiresHumanConfirmation: true;
  provenance: 'model_proposed';
  profile: ConnectorProfile | null;
  plan: IntakePlan | null;
  issues: ModelProposalIssue[];
}

export interface ModelIntakePreview {
  compiled: CompiledModelProfileResult;
  sampleResult: IntakeResult | null;
}

/** Derive the closed-set deterministic transforms from the NCM field definition. */
export function deriveTransformsForField(
  fieldSpec: CanonicalField,
  proposal: ModelFieldProposal,
): Transform[] {
  const transforms: Transform[] = [];
  if (proposal.namePart) {
    transforms.push({ kind: 'name_part', part: proposal.namePart });
    return transforms;
  }
  if (proposal.enumValues && Object.keys(proposal.enumValues).length > 0) {
    const normalized: Record<string, string> = {};
    for (const [k, v] of Object.entries(proposal.enumValues)) {
      normalized[k.trim().toLowerCase()] = v;
    }
    transforms.push({ kind: 'enum', values: normalized });
    return transforms;
  }
  switch (fieldSpec.type) {
    case 'money':
      transforms.push({ kind: 'money' });
      break;
    case 'number':
      transforms.push({ kind: 'number' });
      break;
    case 'date':
    case 'datetime':
      transforms.push(proposal.dayFirst ? { kind: 'date', dayFirst: true } : { kind: 'date' });
      break;
    case 'boolean':
      transforms.push({ kind: 'boolean' });
      break;
    case 'enum':
    case 'string':
    case 'id':
      transforms.push({ kind: 'trim' });
      break;
  }
  return transforms;
}

/**
 * Validate a model's proposed column mapping against the NCM schema and the
 * actual file headers, returning both a compiled `ConnectorProfile` and an
 * `IntakePlan` marked for human confirmation.
 */
export function compileModelProfile(
  proposal: ModelProfileProposal,
  headers: readonly string[],
): CompiledModelProfileResult {
  const issues: ModelProposalIssue[] = [];
  const connector = proposal.connector.trim();
  const exportName = proposal.exportName.trim();

  if (!connector) {
    issues.push({ object: 'profile', reason: 'connector key is required' });
  }
  if (!exportName) {
    issues.push({ object: 'profile', reason: 'exportName is required' });
  }
  if (!proposal.objects || proposal.objects.length === 0) {
    issues.push({ object: 'profile', reason: 'at least one object mapping is required' });
  }

  const compiledObjects: ObjectMapping[] = [];
  const plannedObjects: PlannedObject[] = [];
  const signatureHeaders = new Set<string>();
  const consumedHeaders = new Set<string>();

  for (const objProposal of proposal.objects ?? []) {
    const schemaObj = canonicalObject(objProposal.object);
    if (!schemaObj) {
      issues.push({
        object: String(objProposal.object),
        reason: `unknown canonical object '${String(objProposal.object)}'`,
      });
      continue;
    }

    const validFields = fieldsOf(schemaObj.name);
    const byName = new Map(validFields.map((f) => [f.name, f]));

    let externalIdFrom: readonly string[] | undefined;
    if (objProposal.externalIdFrom) {
      const matchedId = matchHeader([objProposal.externalIdFrom], headers);
      if (!matchedId) {
        issues.push({
          object: schemaObj.name,
          field: 'external_id',
          reason: `externalIdFrom header '${objProposal.externalIdFrom}' is not present in file headers`,
        });
      } else {
        externalIdFrom = [matchedId];
        signatureHeaders.add(matchedId);
        consumedHeaders.add(normalizeHeader(matchedId));
      }
    }

    const compiledFields: FieldMapping[] = [];
    const plannedFields: PlannedField[] = [];
    const seenFields = new Set<string>();

    for (const fieldProposal of objProposal.fields ?? []) {
      const spec = byName.get(fieldProposal.to);
      if (!spec) {
        issues.push({
          object: schemaObj.name,
          field: fieldProposal.to,
          reason: `field '${fieldProposal.to}' does not exist on canonical object '${schemaObj.name}'`,
        });
        continue;
      }
      if (fieldProposal.to === 'external_id' || fieldProposal.to === 'source') {
        issues.push({
          object: schemaObj.name,
          field: fieldProposal.to,
          reason: `'${fieldProposal.to}' is an identity field managed by the intake spine`,
        });
        continue;
      }
      if (seenFields.has(spec.name)) {
        issues.push({
          object: schemaObj.name,
          field: spec.name,
          reason: `duplicate mapping for canonical field '${spec.name}'`,
        });
        continue;
      }

      if (fieldProposal.from) {
        const matched = matchHeader([fieldProposal.from], headers);
        if (!matched) {
          issues.push({
            object: schemaObj.name,
            field: spec.name,
            reason: `source header '${fieldProposal.from}' is not present in file headers`,
          });
          continue;
        }
        seenFields.add(spec.name);
        signatureHeaders.add(matched);
        consumedHeaders.add(normalizeHeader(matched));
        compiledFields.push({
          to: spec.name,
          from: [matched],
          transforms: deriveTransformsForField(spec, fieldProposal),
          ...(fieldProposal.default !== undefined ? { default: fieldProposal.default } : {}),
        });
        plannedFields.push({
          canonicalField: spec.name,
          sourceHeader: matched,
          origin: 'inferred',
          tier: spec.tier,
        });
      } else if (fieldProposal.default !== undefined) {
        seenFields.add(spec.name);
        compiledFields.push({
          to: spec.name,
          from: [],
          default: fieldProposal.default,
        });
        plannedFields.push({
          canonicalField: spec.name,
          sourceHeader: null,
          origin: 'default',
          tier: spec.tier,
        });
      } else {
        issues.push({
          object: schemaObj.name,
          field: spec.name,
          reason: `field '${spec.name}' must specify either a 'from' header or a 'default' value`,
        });
      }
    }

    const missingRequired = requiredFields(schemaObj.name).filter(
      (req) => req !== 'source' && req !== 'external_id' && !seenFields.has(req),
    );

    compiledObjects.push({
      object: schemaObj.name,
      ...(externalIdFrom ? { externalIdFrom } : {}),
      fields: compiledFields,
    });
    plannedObjects.push({
      object: schemaObj.name,
      fields: plannedFields,
      missingRequired,
      usable: missingRequired.length === 0 && plannedFields.length > 0,
    });
  }

  if (issues.length > 0) {
    return {
      ok: false,
      requiresHumanConfirmation: true,
      provenance: 'model_proposed',
      profile: null,
      plan: null,
      issues,
    };
  }

  const signature = signatureHeaders.size > 0 ? [...signatureHeaders] : headers.slice(0, 1);

  const profile: ConnectorProfile = {
    connector,
    exportName,
    signature,
    objects: compiledObjects,
    ...(proposal.knownGaps ? { knownGaps: [...proposal.knownGaps] } : {}),
  };

  const plan: IntakePlan = {
    profile: { connector, exportName },
    objects: plannedObjects,
    unmappedHeaders: headers.filter((h) => !consumedHeaders.has(normalizeHeader(h))),
    knownGaps: proposal.knownGaps ? [...proposal.knownGaps] : [],
  };

  return {
    ok: true,
    requiresHumanConfirmation: true,
    provenance: 'model_proposed',
    profile,
    plan,
    issues: [],
  };
}

/**
 * Compile a model column proposal and dry-run it against sample rows so a human
 * can inspect the parsed canonical records and any rejected rows before confirming.
 */
export function previewModelIntake(
  proposal: ModelProfileProposal,
  headers: readonly string[],
  sampleRows: readonly SourceRow[],
): ModelIntakePreview {
  const compiled = compileModelProfile(proposal, headers);
  if (!compiled.ok || !compiled.plan || !compiled.profile) {
    return { compiled, sampleResult: null };
  }
  const sampleResult = runIntake(
    sampleRows,
    compiled.plan,
    compiled.profile,
    compiled.profile.connector,
  );
  return { compiled, sampleResult };
}
