/**
 * formDescriptorV1 — a generated form, stored as a SPEC rather than as code.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * WHY A DESCRIPTOR AND NOT GENERATED CODE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * The obvious way to build a UI generator is to have the model emit component
 * code and store it. That is the wrong answer here, for four reasons that all
 * bite in a multi-tenant product:
 *
 *   1. SECURITY. Stored code from a model, rendered in another org's session,
 *      is arbitrary script execution against their data. There is no sandbox
 *      cheap enough to make that safe, and `.claude/rules/security-truth.md`
 *      is explicit that the durable control is making the capability
 *      unavailable rather than the intent unlikely.
 *   2. THEMING. Code freezes whatever colours and spacing it was written with.
 *      A descriptor is rendered by OUR components, so it inherits the glass
 *      kit and the scene tokens automatically and is correct in both scenes
 *      without the generator knowing a single hex value.
 *   3. MAINTENANCE. Fix a bug in a renderer once and every org gets it. Fix a
 *      bug in generated code and you have as many frozen copies as you have
 *      forms.
 *   4. PORTABILITY. This is the one that matters most here. A descriptor is
 *      not tied to a screen. The same intake form can be rendered as a web
 *      form, read aloud, or walked through one question at a time over SMS by
 *      `sms-gateway`. You cannot text somebody a React component.
 *
 * So the model's job is CONSTRAINED GENERATION into the schema below, and the
 * variety comes from composition (which fields, which labels, which options),
 * never from novel visual code. This mirrors `programSurfaceV1`, which already
 * stores modules as `{ type, config }` rather than markup.
 *
 * Versioned in the name so a v2 can land beside it without a migration.
 */

export const FORM_DESCRIPTOR_VERSION = 1 as const;

/** Every field kind a renderer must know how to draw. Closed on purpose. */
export const FORM_FIELD_TYPES = [
  'short_text',
  'long_text',
  'email',
  'phone',
  'number',
  'date',
  'single_select',
  'multi_select',
  'yes_no',
  'photo',
] as const;

export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

/**
 * Fields that collect information about an identifiable person. Marked in the
 * descriptor itself so a reviewer, an erasure plan, and the consent copy can
 * all read the same signal instead of each guessing from the label.
 */
export const PERSONAL_FIELD_TYPES: ReadonlySet<FormFieldType> = new Set(['email', 'phone']);

export interface FormFieldOptionV1 {
  value: string;
  label: string;
}

export interface FormFieldV1 {
  /** Stable key. Answers are stored under this, so renaming a label is safe. */
  key: string;
  type: FormFieldType;
  label: string;
  /** Shown under the control. The generator uses it to explain an unusual field. */
  help?: string | null;
  required: boolean;
  /** Only meaningful for the select types. */
  options?: FormFieldOptionV1[];
  /**
   * Why the generator included this field, in one sentence, from the program's
   * own facts. Kept because a form nobody can justify is a form nobody should
   * publish, and it makes the review step real rather than decorative.
   */
  rationale?: string | null;
}

export interface FormDescriptorV1 {
  version: typeof FORM_DESCRIPTOR_VERSION;
  title: string;
  description?: string | null;
  fields: FormFieldV1[];
  /** Shown to the person after they submit. */
  confirmationMessage?: string | null;
  /**
   * Review flags the generator raises about its own output. A minors' photo
   * release is the motivating case: it is a legitimate field and a legal
   * question, and shipping it silently would do the org harm.
   */
  reviewNotes?: string[];
}

const MAX_FIELDS = 40;
const MAX_LABEL = 200;

export interface DescriptorIssue {
  field: string;
  message: string;
}

export interface DescriptorResult {
  ok: boolean;
  descriptor: FormDescriptorV1 | null;
  issues: DescriptorIssue[];
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isFieldType(value: unknown): value is FormFieldType {
  return typeof value === 'string' && (FORM_FIELD_TYPES as readonly string[]).includes(value);
}

/** `Grade level!` -> `grade_level`. Deterministic so answers stay addressable. */
export function toFieldKey(label: string, index: number): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return slug || `field_${index + 1}`;
}

/**
 * Parse an untrusted candidate (model output, or a row read back) into a
 * descriptor. Unknown keys are dropped rather than carried, because anything
 * that survives here eventually reaches a renderer.
 */
export function parseFormDescriptor(candidate: unknown): DescriptorResult {
  const issues: DescriptorIssue[] = [];
  if (!candidate || typeof candidate !== 'object') {
    return { ok: false, descriptor: null, issues: [{ field: 'form', message: 'Not a form.' }] };
  }
  const raw = candidate as Record<string, unknown>;

  const title = str(raw.title);
  if (!title) issues.push({ field: 'title', message: 'The form needs a title.' });
  if (title.length > MAX_LABEL) {
    issues.push({ field: 'title', message: 'That title is too long.' });
  }

  const rawFields = Array.isArray(raw.fields) ? raw.fields : [];
  if (rawFields.length === 0) {
    issues.push({ field: 'fields', message: 'The form needs at least one question.' });
  }
  if (rawFields.length > MAX_FIELDS) {
    issues.push({ field: 'fields', message: `A form may have at most ${MAX_FIELDS} questions.` });
  }

  const seenKeys = new Set<string>();
  const fields: FormFieldV1[] = [];

  rawFields.slice(0, MAX_FIELDS).forEach((entry, index) => {
    const row = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const label = str(row.label);
    const type = row.type;

    if (!label) {
      issues.push({ field: `fields.${index}`, message: 'Every question needs a label.' });
      return;
    }
    if (!isFieldType(type)) {
      issues.push({ field: `fields.${index}`, message: `"${label}" has an unknown answer type.` });
      return;
    }

    // A duplicate key would make one answer overwrite another on submit.
    let key = str(row.key) || toFieldKey(label, index);
    if (seenKeys.has(key)) key = `${key}_${index + 1}`;
    seenKeys.add(key);

    const needsOptions = type === 'single_select' || type === 'multi_select';
    const options = Array.isArray(row.options)
      ? row.options
          .map((opt) => {
            const o = (opt && typeof opt === 'object' ? opt : {}) as Record<string, unknown>;
            const optLabel = str(o.label) || str(o.value);
            const optValue = str(o.value) || optLabel;
            return optLabel ? { value: optValue, label: optLabel } : null;
          })
          .filter((o): o is FormFieldOptionV1 => o !== null)
      : [];

    if (needsOptions && options.length === 0) {
      issues.push({ field: `fields.${index}`, message: `"${label}" is a choice with no options.` });
      return;
    }

    fields.push({
      key,
      type,
      label: label.slice(0, MAX_LABEL),
      help: str(row.help) || null,
      required: row.required === true,
      ...(needsOptions ? { options } : {}),
      rationale: str(row.rationale) || null,
    });
  });

  const reviewNotes = Array.isArray(raw.reviewNotes)
    ? raw.reviewNotes.map((n) => str(n)).filter(Boolean)
    : [];

  const descriptor: FormDescriptorV1 = {
    version: FORM_DESCRIPTOR_VERSION,
    title,
    description: str(raw.description) || null,
    fields,
    confirmationMessage: str(raw.confirmationMessage) || null,
    reviewNotes,
  };

  return { ok: issues.length === 0, descriptor: issues.length === 0 ? descriptor : null, issues };
}

/** Does this form collect information about an identifiable person? */
export function descriptorCollectsPersonalData(descriptor: FormDescriptorV1): boolean {
  return descriptor.fields.some(
    (f) => PERSONAL_FIELD_TYPES.has(f.type) || /\bname\b/i.test(f.label),
  );
}

/**
 * The same descriptor as an ordered list of questions to ask one at a time.
 * This is the whole portability argument made concrete: `sms-gateway` can walk
 * this without knowing anything about React.
 */
export function descriptorToPromptSequence(descriptor: FormDescriptorV1): string[] {
  return descriptor.fields.map((field) => {
    const optional = field.required ? '' : ' (optional)';
    if (field.options?.length) {
      return `${field.label}${optional}: ${field.options.map((o) => o.label).join(', ')}`;
    }
    return `${field.label}${optional}`;
  });
}
