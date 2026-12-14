/**
 * The canonical schema: the shape every provider's records normalize into.
 *
 * Split out of connectorRegistry.ts on 2026-08-27, when the delivery and grants
 * objects took that file into the modularity warn band. The seam is the same
 * kind the earlier split used, one level down: connectorRegistry.ts describes
 * the PROVIDERS we can reach, and this file describes the SHAPE their records
 * become. Those change for different reasons. A new adapter touches the first; a
 * new kind of record touches the second.
 *
 * connectorRegistry.ts re-exports this, and connectorGovernance.ts re-exports
 * that, so no import site changed.
 *
 * ── The three halves, and why the split matters ──────────────────────────────
 *
 * Until 2026-08-27 all six objects here were fundraising-shaped: constituent,
 * gift, recurring series, fundraising dimension, note, tag. That is the right
 * shape for a donor CRM and it is why a third of the connector catalog could not
 * be mapped at all. The systems of record for the WORK have no donor in them.
 *
 *   fundraising   constituent, gift, recurring_giving_series,
 *                 fundraising_dimension, note, tag
 *   delivery      client, service_episode, service_delivery, outcome_measure,
 *                 volunteer_shift            -> adapters/mappers/canonicalDelivery.ts
 *   grants        grant_application, grant_report
 *                                            -> adapters/mappers/canonicalGrants.ts
 *
 * The TypeScript interfaces live next to the mappers, in the files named above.
 * This file is the machine-readable field list that `defineConnector` validates
 * a spec's completeness against; the two are kept in agreement by hand and by
 * `tests/unit/integrations/connectorGovernance.test.ts`.
 */

export const CANONICAL_SCHEMA_SPEC = {
  constituent: {
    required: ['external_id', 'entity_type'],
    fields: [
      'first_name',
      'last_name',
      'name',
      'email',
      'phone',
      'org_name',
      'address_line1',
      'address_city',
      'address_state',
      'address_zip',
      'notes_summary',
      'tags',
      'source_updated_at',
    ],
  },
  gift: {
    required: ['external_id', 'amount', 'created_at'],
    fields: [
      'amount',
      'currency',
      'status',
      'campaign',
      'appeal',
      'fund',
      'payment_method',
      'deductible_amount',
      'deposited_amount',
      'received_date',
      'source_updated_at',
      'recurring_series_id',
      // The donor this gift belongs to, in the PROVIDER's id space, joined
      // against `constituent.external_id` by `donorLookup` in mappers/rows.ts.
      //
      // Added 2026-09-02. `CanonicalGift` has declared it since the mapping
      // layer was written and every row builder depends on it: `aggregateGifts`
      // skips a gift without it, `donorRefForGift` returns undefined, and the
      // donation row's donor_name/donor_email land null while the contact's
      // total_given and gift_count read zero. It was absent HERE, so
      // `defineConnector` rejected it in a spec's `map` as "not a canonical
      // field" and every gift synced through `SpecDrivenAdapter` arrived
      // unattributed. The interface and the field list are kept in agreement by
      // hand; this is what that costs when they drift.
      'constituent_external_id',
    ],
  },
  recurring_giving_series: {
    required: ['external_id'],
    fields: [
      'status',
      'amount',
      'currency',
      'frequency',
      'interval_count',
      'start_date',
      'end_date',
      'source_updated_at',
    ],
  },
  fundraising_dimension: {
    required: ['dimension_type', 'external_id'],
    fields: ['name', 'status', 'source_updated_at'],
  },
  note: {
    required: ['external_id'],
    fields: ['body', 'created_at', 'source_updated_at'],
  },
  tag: {
    required: ['name'],
    fields: ['name'],
  },

  // ── The delivery half ──────────────────────────────────────────────────────
  //
  // Added 2026-08-27. Every object above this line is fundraising-shaped, which
  // is correct for a donor CRM and is why a third of the connector catalog could
  // not be mapped at all: the systems of record for the WORK (Apricot,
  // CaseWorthy, Clarity HMIS, Link2Feed, Primarius, VolunteerHub) have no
  // canonical target for the person served or the thing delivered.
  //
  // Shapes and reasoning live in `adapters/mappers/canonicalDelivery.ts`. Four
  // are derived from HUD's HMIS CSV FY2026 spec, the only mandated schema in the
  // sector; `volunteer_shift` is not, because HMIS has no volunteer concept.

  client: {
    required: ['external_id', 'identity_hashed'],
    fields: [
      'first_name',
      'last_name',
      'name_quality',
      'dob_quality',
      'veteran_status',
      'source_org_external_id',
      'source_updated_at',
      'deleted_at',
    ],
  },
  service_episode: {
    required: ['external_id', 'client_external_id', 'entry_date'],
    fields: [
      'program_external_id',
      'exit_date',
      'exit_destination',
      'household_external_id',
      'relationship_to_head_of_household',
      'disabling_condition',
      'source_updated_at',
      'deleted_at',
    ],
  },
  service_delivery: {
    required: ['external_id', 'delivered_on'],
    fields: [
      'client_external_id',
      'episode_external_id',
      'program_external_id',
      'service_type',
      'service_subtype',
      'quantity',
      'unit',
      'assistance_amount',
      'currency',
      'source_updated_at',
      'deleted_at',
    ],
  },
  outcome_measure: {
    required: ['external_id', 'client_external_id', 'measured_at', 'measure_key'],
    fields: [
      'episode_external_id',
      'collection_stage',
      'value_text',
      'value_number',
      'value_unit',
      'source_updated_at',
      'deleted_at',
    ],
  },
  // ── The grants half ────────────────────────────────────────────────────────
  //
  // Shapes and reasoning in `adapters/mappers/canonicalGrants.ts`. Common ground
  // across Foundant, Submittable, Fluxx and Instrumentl. `grant_report` is here
  // because a missed report is how a renewal is lost, and it is invisible in
  // every donor CRM: the money already landed, so nothing in the fundraising
  // model has a reason to still be tracking it.

  grant_application: {
    required: ['external_id'],
    fields: [
      'funder_name',
      'opportunity_external_id',
      'opportunity_title',
      'program_external_id',
      'status',
      'amount_requested',
      'amount_awarded',
      'currency',
      'submitted_at',
      'decided_at',
      'deadline',
      'period_start',
      'period_end',
      'source_updated_at',
      'deleted_at',
    ],
  },
  grant_report: {
    required: ['external_id', 'application_external_id'],
    fields: [
      'report_type',
      'due_date',
      'submitted_at',
      'status',
      'period_start',
      'period_end',
      'source_updated_at',
      'deleted_at',
    ],
  },

  volunteer_shift: {
    required: ['external_id', 'volunteer_external_id'],
    fields: [
      'opportunity_external_id',
      'program_external_id',
      'starts_at',
      'ends_at',
      'hours_logged',
      'status',
      'role',
      'location',
      'source_updated_at',
      'deleted_at',
    ],
  },
};
