/**
 * The Nonprofit Canonical Model (NCM) v1: a vendor-neutral description of the
 * things a nonprofit's software knows about.
 *
 * ── Why this exists ──────────────────────────────────────────────────────────
 *
 * Healthcare has FHIR. Banking has ISO 20022. Education has Ed-Fi. Every one of
 * those made a sector's data portable by publishing a neutral model that no
 * single vendor owns. The nonprofit sector has no equivalent. NPSP is a
 * Salesforce object layout, Blackbaud's schema is Blackbaud's, and everything
 * else is a CSV whose column names were chosen by whoever built the export.
 *
 * The consequence is the thing every nonprofit already feels: their donor
 * database, their food pantry intake, their auction night and their volunteer
 * portal each hold a different piece of the same organization, and nothing can
 * see across them. Not because integration is hard, but because there is no
 * agreed noun for "a person we serve" that all four could map onto.
 *
 * This file is that agreed set of nouns. It is deliberately written to be
 * publishable: no Mind Light table names, no `nonprofit_id`, no Supabase types,
 * no assumption that the consumer is us. `CANONICAL_OBJECTS` below is the whole
 * spec, and it is data, so it can be served as JSON from a public endpoint
 * without a rewrite.
 *
 * ── The shape of the model ───────────────────────────────────────────────────
 *
 * Every object carries `external_id` (the id in the system it came from) and
 * `source` (which system that was). Those two together are the identity spine:
 * they are what makes a second import from the same tool an update rather than
 * a duplicate, and what lets a person be recognized as the same human across a
 * CRM, a pantry intake, and a gala bidder list.
 *
 * **How `id` fields link, and the mistake it is easy to make.** A field typed
 * `id`, such as `service_delivery.person_id`, holds the SOURCE system's id, so
 * within one import it equals the related record's `external_id`. It is not a
 * Mind Light primary key and cannot be, because the intake is pure and resolves
 * nothing against a database. A profile therefore fills `person_id` from the
 * SAME column the `person` object uses as its `externalIdFrom`.
 *
 * Forgetting that is not a cosmetic slip. Three shipped profiles omitted it,
 * `person_id` is required on both `service_delivery` and `volunteer_shift`, and
 * the object consequently planned as unusable and produced zero records for
 * every row of every file. A pantry import returned clients and no visits.
 * `canonical-intake.test.ts` now feeds every profile its own declared headers
 * and fails when any object it claims cannot be built.
 *
 * Fields are `required`, `core`, or `extended`. The distinction is a promise
 * about behavior, not a taxonomy:
 *   required : the record is rejected without it
 *   core     : mapped, stored, and queryable
 *   extended : mapped and stored, but no product surface reads it yet
 * A connector that fills only `required` still produces a usable record. That
 * matters because it is what lets a tool be supported before the workspace that
 * displays it in full is finished.
 *
 * ── The rule that makes partial support honest ───────────────────────────────
 *
 * Nothing here is allowed to silently drop a column. Whatever an import cannot
 * place lands in `unmapped` on the record, verbatim, with its original header.
 * Fidelity can be partial; loss cannot be silent. That single rule is what
 * makes it correct to accept a OneCause export today, take the money and the
 * people, and hold the bid history until there is somewhere to put it.
 */

/** Objects in NCM v1. Adding one is a version bump, not an edit. */
export type CanonicalObjectName =
  | 'person'
  | 'organization'
  | 'gift'
  | 'pledge'
  | 'recurring_gift'
  | 'campaign'
  | 'grant'
  | 'event'
  | 'registration'
  | 'auction_lot'
  | 'volunteer_shift'
  | 'service_delivery'
  | 'inventory_flow'
  | 'engagement'
  | 'note'
  | 'account'
  | 'ledger_entry';

export type FieldTier = 'required' | 'core' | 'extended';

export type FieldType =
  'string' | 'number' | 'money' | 'date' | 'datetime' | 'boolean' | 'enum' | 'id';

export interface CanonicalField {
  name: string;
  type: FieldType;
  tier: FieldTier;
  /** What this means, in the sector's own words. Published with the spec. */
  describes: string;
  /** Closed value set for `enum` fields. */
  values?: readonly string[];
  /** Object this points at, for `id` fields. */
  references?: CanonicalObjectName;
}

export interface CanonicalObject {
  name: CanonicalObjectName;
  /** One line a nonprofit director would recognize without training. */
  describes: string;
  /** Which real systems emit this shape. Guides mapping authors. */
  emittedBy: string;
  fields: readonly CanonicalField[];
}

/** Present on every object; declared once rather than repeated seventeen times. */
export const IDENTITY_FIELDS: readonly CanonicalField[] = [
  {
    name: 'external_id',
    type: 'string',
    tier: 'required',
    describes: 'The id this record has in the system it came from.',
  },
  {
    name: 'source',
    type: 'string',
    tier: 'required',
    describes: 'Connector key of the system it came from, e.g. onecause.',
  },
  {
    name: 'source_updated_at',
    type: 'datetime',
    tier: 'core',
    describes: 'When the source system last changed this record.',
  },
];
