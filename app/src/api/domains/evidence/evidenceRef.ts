/**
 * @module features/artifacts/evidence/evidenceRef
 *
 * What a citation points AT: the closed vocabulary of evidence kinds, how a ref
 * is written, and which table and columns each kind resolves against.
 *
 * Until this existed, `setCitation({ ref })` took an arbitrary string. Nothing
 * checked that the row was real, that it belonged to the caller's org, or that
 * it said anything like what the sentence claimed. The trust view could
 * therefore report a citation "intact" while pointing at nothing at all, which
 * made it decoration rather than evidence.
 *
 * KIND NAMES ARE BORROWED, NOT INVENTED. `outcome`, `program`, `donation` and
 * `transaction` are the same names Phil uses in `PhilCitationKind`, so a
 * citation Phil emits and one a person attaches in the editor mean the same
 * thing. The shapes are deliberately NOT shared: Phil's union carries per-kind
 * fields for an envelope, while a resolver needs one uniform
 * `(kind, id) -> (label, value)` mapping. Same vocabulary, different job.
 *
 * ADDING A KIND IS ONE ENTRY in `EVIDENCE_DESCRIPTORS`. That is the point of the
 * table: the resolver, the batcher, and the value check all read it, so none of
 * them needs a per-kind branch.
 *
 * Pure. No I/O, no React. No `any`.
 */

/** Evidence kinds an artifact citation may point at. Closed. */
export const EVIDENCE_KINDS = ['outcome', 'program', 'donation', 'transaction'] as const;

export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** A parsed `kind:id` reference. */
export interface EvidenceRef {
  kind: EvidenceKind;
  id: string;
}

/**
 * How one kind resolves.
 *
 * `valueColumn` is the number a document actually quotes, and it is the axis a
 * citation is re-checked against. `labelColumn` is what a human reads in a
 * hover or a footnote and is NEVER used for verification: renaming a program
 * does not falsify a claim about how many people it served.
 */
export interface EvidenceDescriptor {
  kind: EvidenceKind;
  /** Table the row lives in. */
  table: string;
  /** Column holding the quotable value. */
  valueColumn: string;
  /** Column holding the human label. */
  labelColumn: string;
  /** Optional column naming the value's unit (currency, "meals", ...). */
  unitColumn?: string;
  /**
   * Column that, when true, means the label must NOT be shown. Donations carry
   * `is_anonymous`, and an anonymous gift quoted by name in a board report is a
   * real breach of what the donor was promised. Enforced in the resolver, not
   * left to each caller to remember.
   */
  suppressLabelColumn?: string;
  /** Fallback label when the real one is suppressed or missing. */
  labelFallback: string;
}

export const EVIDENCE_DESCRIPTORS: Readonly<Record<EvidenceKind, EvidenceDescriptor>> = {
  outcome: {
    kind: 'outcome',
    table: 'nonprofit_program_outcomes',
    valueColumn: 'metric_achieved',
    labelColumn: 'metric_name',
    unitColumn: 'metric_unit',
    labelFallback: 'Outcome',
  },
  program: {
    kind: 'program',
    table: 'nonprofit_programs',
    valueColumn: 'beneficiaries_served',
    labelColumn: 'name',
    labelFallback: 'Program',
  },
  donation: {
    kind: 'donation',
    table: 'donations',
    valueColumn: 'amount',
    labelColumn: 'donor_name',
    unitColumn: 'currency',
    suppressLabelColumn: 'is_anonymous',
    labelFallback: 'Anonymous donor',
  },
  transaction: {
    kind: 'transaction',
    table: 'financial_transactions',
    valueColumn: 'amount',
    labelColumn: 'description',
    labelFallback: 'Transaction',
  },
};

/** The columns one kind's query must select. Stable order, id first. */
export function descriptorColumns(descriptor: EvidenceDescriptor): string[] {
  const columns = ['id', descriptor.valueColumn, descriptor.labelColumn];
  if (descriptor.unitColumn) columns.push(descriptor.unitColumn);
  if (descriptor.suppressLabelColumn) columns.push(descriptor.suppressLabelColumn);
  // A kind whose label and value are the same column would otherwise select it
  // twice, which PostgREST rejects.
  return [...new Set(columns)];
}

/** True when `value` names a known evidence kind. */
export function isEvidenceKind(value: unknown): value is EvidenceKind {
  return typeof value === 'string' && (EVIDENCE_KINDS as readonly string[]).includes(value);
}

/**
 * Ids are uuids in every table above. Checked so a malformed ref fails at parse
 * rather than becoming a database query with a junk filter.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Write a ref. The inverse of `parseEvidenceRef`. */
export function formatEvidenceRef(kind: EvidenceKind, id: string): string {
  return `${kind}:${id}`;
}

/**
 * Parse `kind:id`, or null when it is not a usable reference.
 *
 * Fails closed on an unknown kind and on a malformed id. A ref that cannot be
 * parsed is reported `unresolved` by the resolver rather than ignored, because
 * a citation nobody can check is exactly the thing a reader needs told.
 */
export function parseEvidenceRef(ref: unknown): EvidenceRef | null {
  if (typeof ref !== 'string') return null;
  const separator = ref.indexOf(':');
  if (separator <= 0) return null;
  const kind = ref.slice(0, separator);
  const id = ref.slice(separator + 1);
  if (!isEvidenceKind(kind) || !UUID.test(id)) return null;
  return { kind, id };
}

/** Group refs by kind, dropping unparseable ones into `invalid`. */
export function groupRefsByKind(refs: readonly string[]): {
  byKind: Map<EvidenceKind, Set<string>>;
  invalid: string[];
} {
  const byKind = new Map<EvidenceKind, Set<string>>();
  const invalid: string[] = [];
  for (const ref of refs) {
    const parsed = parseEvidenceRef(ref);
    if (!parsed) {
      invalid.push(ref);
      continue;
    }
    const bucket = byKind.get(parsed.kind);
    if (bucket) bucket.add(parsed.id);
    else byKind.set(parsed.kind, new Set([parsed.id]));
  }
  return { byKind, invalid };
}
