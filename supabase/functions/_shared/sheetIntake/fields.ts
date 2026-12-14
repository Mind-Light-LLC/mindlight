/**
 * What a nonprofit's spreadsheet can be, and which Mind Light fields each kind
 * of sheet maps onto (Edge / Deno runtime).
 *
 * A fact about NONPROFITS, not about the model (model-dependence.md): the kinds
 * of sheets an organization keeps, the record each lands in, and the header
 * words people use for each field. The model reads this catalog to propose a
 * mapping, and `classify.ts` reads the same catalog for the no-model baseline,
 * so a better model only makes the proposal better.
 *
 * Donor and gift field keys are the donor importer's own keys
 * (src/features/overview/components/donor-importer/mappingFields.ts), so a
 * confirmed mapping hands to that importer without translation.
 *
 * `required` is a list of any-of groups: the sheet carries its meaning only when
 * every group has at least one mapped field. OB6 reads an unmet group as
 * "Mind Light cannot manage this sheet yet".
 */

export const SHEET_KINDS = [
  'donors',
  'gifts',
  'grants',
  'budget',
  'program_data',
  'volunteers',
  'other',
] as const;
export type SheetKind = (typeof SHEET_KINDS)[number];

export const COLUMN_TYPES = [
  'empty',
  'text',
  'number',
  'currency',
  'date',
  'boolean',
  'email',
  'phone',
  'id',
] as const;
export type ColumnType = (typeof COLUMN_TYPES)[number];

export interface TargetField {
  key: string;
  label: string;
  /** Column types this field accepts. */
  types: readonly ColumnType[];
  /** Lowercase header words that name this field. */
  hints: readonly string[];
  /** Header words that mean a different thing: "Last Gift Amount" is a donor summary, not a gift. */
  avoid?: readonly string[];
}

export interface SheetKindDef {
  kind: Exclude<SheetKind, 'other'>;
  label: string;
  /** The record the rows land in. */
  destination: string;
  /** True when a confirmed mapping has an import path today. */
  importable: boolean;
  required: readonly (readonly string[])[];
  fields: readonly TargetField[];
}

const NAME: readonly ColumnType[] = ['text'];
const MONEY: readonly ColumnType[] = ['currency', 'number'];
const DATE: readonly ColumnType[] = ['date'];
const COUNT: readonly ColumnType[] = ['number'];

const f = (
  key: string,
  label: string,
  types: readonly ColumnType[],
  hints: readonly string[],
  avoid?: readonly string[],
): TargetField => ({ key, label, types, hints, ...(avoid ? { avoid } : {}) });

/** A per-donor summary column (last, first, total gift) is not a gift of its own. */
const SUMMARY = ['last', 'first', 'total', 'largest', 'lifetime', 'average'];

const PERSON: readonly TargetField[] = [
  f('donor_name', 'Donor name', NAME, ['full name', 'donor name', 'constituent name', 'name']),
  f('first_name', 'First name', NAME, ['first name', 'first', 'given name']),
  f('last_name', 'Last name', NAME, ['last name', 'last', 'surname', 'family name']),
  f('org_name', 'Organization name', NAME, ['organization', 'company', 'employer', 'business']),
  f('donor_email', 'Email', ['email'], ['email', 'e-mail']),
  f('phone', 'Phone', ['phone', 'text'], ['phone', 'mobile', 'cell', 'telephone']),
  f(
    'constituent_id',
    'Donor ID from your system',
    ['id', 'number', 'text'],
    ['constituent id', 'donor id', 'contact id', 'account id', 'id'],
  ),
  f('address_line1', 'Street address', NAME, ['street', 'address', 'address line 1']),
  f('address_city', 'City', NAME, ['city', 'town']),
  f('address_state', 'State', NAME, ['state', 'province']),
  f('address_zip', 'Postal code', ['number', 'text', 'id'], ['zip', 'postal', 'postcode']),
  f('tags', 'Tags', NAME, ['tags', 'groups', 'segments']),
];

const DONOR_IDENTITY = ['donor_name', 'last_name', 'org_name', 'donor_email', 'constituent_id'];

export const SHEET_KIND_DEFS: readonly SheetKindDef[] = [
  {
    kind: 'donors',
    label: 'Donor list',
    destination: 'Donors',
    importable: true,
    required: [DONOR_IDENTITY],
    fields: PERSON,
  },
  {
    kind: 'gifts',
    label: 'Gift history',
    destination: 'Donors and gifts',
    importable: true,
    required: [['amount'], ['created_at'], DONOR_IDENTITY],
    fields: [
      ...PERSON,
      f('amount', 'Gift amount', MONEY, ['gift amount', 'amount', 'donation'], SUMMARY),
      f(
        'created_at',
        'Gift date',
        DATE,
        ['gift date', 'date received', 'donation date', 'date'],
        SUMMARY,
      ),
      f(
        'source_gift_id',
        'Gift ID from your system',
        ['id', 'text'],
        ['gift id', 'transaction id'],
      ),
      f('campaign', 'Campaign', NAME, ['campaign']),
      f('fund', 'Fund', NAME, ['fund', 'designation']),
      f('appeal', 'Appeal', NAME, ['appeal']),
      f('gift_type', 'Gift type', NAME, ['gift type', 'type']),
      f('payment_method', 'Payment method', NAME, ['payment method', 'method', 'tender']),
    ],
  },
  {
    kind: 'grants',
    label: 'Grant tracker',
    destination: 'Grants',
    importable: false,
    required: [['funder_name'], ['grant_name']],
    fields: [
      f('funder_name', 'Funder', NAME, ['funder', 'foundation', 'grantor']),
      f('grant_name', 'Grant name', NAME, ['grant name', 'grant', 'opportunity', 'title']),
      f('program_name', 'Program', NAME, ['program', 'focus area']),
      f('amount_requested', 'Amount requested', MONEY, ['amount requested', 'request', 'ask']),
      f('amount_awarded', 'Amount awarded', MONEY, ['amount awarded', 'award', 'awarded']),
      f('deadline', 'Application deadline', DATE, ['application deadline', 'deadline', 'due date']),
      f('status', 'Status', NAME, ['status', 'stage']),
      f('report_due', 'Report due', DATE, ['report due', 'reporting', 'report']),
    ],
  },
  {
    kind: 'budget',
    label: 'Budget',
    destination: 'Finances',
    importable: false,
    required: [['category'], ['planned_amount']],
    fields: [
      f('category', 'Line item or category', NAME, ['category', 'line item', 'account', 'expense']),
      f('planned_amount', 'Budgeted amount', MONEY, ['budget', 'budgeted', 'planned', 'amount']),
      f('actual_amount', 'Actual amount', MONEY, ['actual', 'spent', 'ytd']),
      f('fiscal_year', 'Fiscal year', ['number', 'text'], ['fiscal year', 'fy', 'year']),
      f('program_name', 'Program', NAME, ['program', 'department']),
      f('notes', 'Notes', NAME, ['notes', 'comments']),
    ],
  },
  {
    kind: 'program_data',
    label: 'Program log',
    destination: 'Programs',
    importable: false,
    required: [['program_name'], ['service_date']],
    fields: [
      f('service_date', 'Date', DATE, ['session date', 'service date', 'date']),
      f('program_name', 'Program', NAME, ['program', 'service', 'activity']),
      f('location', 'Site', NAME, ['site', 'location', 'venue']),
      f('participants', 'Participants', COUNT, [
        'participants',
        'attendance',
        'attendees',
        'served',
      ]),
      f('hours', 'Hours', COUNT, ['hours', 'duration']),
      f('staff_name', 'Staff or facilitator', NAME, ['facilitator', 'staff', 'instructor', 'lead']),
      f('notes', 'Notes', NAME, ['notes', 'comments']),
    ],
  },
  {
    kind: 'volunteers',
    label: 'Volunteer roster',
    destination: 'Volunteers',
    importable: false,
    required: [['first_name', 'volunteer_name']],
    fields: [
      f('volunteer_name', 'Volunteer name', NAME, ['volunteer name', 'volunteer', 'name']),
      f('first_name', 'First name', NAME, ['first name', 'first']),
      f('last_name', 'Last name', NAME, ['last name', 'last', 'surname']),
      f('email', 'Email', ['email'], ['email']),
      f('phone', 'Phone', ['phone', 'text'], ['phone', 'mobile', 'cell']),
      f('role', 'Role', NAME, ['role', 'position', 'shift']),
      f('total_hours', 'Hours', COUNT, ['hours', 'total hours']),
      f('start_date', 'Start date', DATE, ['start date', 'joined', 'since']),
    ],
  },
];

export function kindDef(kind: SheetKind): SheetKindDef | null {
  return SHEET_KIND_DEFS.find((def) => def.kind === kind) ?? null;
}

/** Kinds and field labels for the review screen, so the browser keeps no copy of the catalog. */
export function catalogSummary() {
  return SHEET_KIND_DEFS.map((def) => ({
    kind: def.kind,
    label: def.label,
    fields: def.fields.map((field) => ({ key: field.key, label: field.label })),
  }));
}

export function isSheetKind(value: unknown): value is SheetKind {
  return typeof value === 'string' && (SHEET_KINDS as readonly string[]).includes(value);
}

/** The any-of groups no mapped field satisfies, as field keys joined with " or ". */
export function unmetRequired(kind: SheetKind, mappedKeys: readonly string[]): string[] {
  const def = kindDef(kind);
  if (!def) return [];
  const mapped = new Set(mappedKeys);
  return def.required
    .filter((group) => !group.some((key) => mapped.has(key)))
    .map((group) => group.join(' or '));
}
