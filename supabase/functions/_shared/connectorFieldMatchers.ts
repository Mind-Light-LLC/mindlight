/**
 * The column-name patterns that guess a canonical target for a source field.
 *
 * Split out of connectorGovernance.ts on 2026-08-27, when the delivery-half
 * matchers took that file into the modularity warn band. Same seam the registry
 * split used: this is DATA, a list of guesses about what vendors call things,
 * and connectorGovernance.ts is the logic that applies it and everything else.
 * They change for different reasons and at very different rates.
 *
 * ── Order is load-bearing ────────────────────────────────────────────────────
 *
 * `previewFieldMappings` takes the FIRST match, and the fundraising matchers are
 * declared first. So an unscoped `first_name` resolves to `constituent`, never
 * to `client`. That is deliberate and it is why the delivery matchers below are
 * only reachable when the caller passes an `entity`: a delivery connector that
 * forgot to scope should get NO mapping, not a client row filed as a donor.
 *
 * Do not reorder to "fix" a missing delivery match. Pass the entity.
 */

export const FIELD_MATCHERS = [
  {
    canonicalObject: 'constituent',
    canonicalField: 'first_name',
    patterns: [/first.?name/i, /given.?name/i],
  },
  {
    canonicalObject: 'constituent',
    canonicalField: 'last_name',
    patterns: [/last.?name/i, /surname/i, /family.?name/i],
  },
  {
    canonicalObject: 'constituent',
    canonicalField: 'name',
    patterns: [/full.?name/i, /^name$/i, /display.?name/i],
  },
  { canonicalObject: 'constituent', canonicalField: 'email', patterns: [/e-?mail/i, /email/i] },
  {
    canonicalObject: 'constituent',
    canonicalField: 'phone',
    patterns: [/phone/i, /mobile/i, /telephone/i],
  },
  {
    canonicalObject: 'constituent',
    canonicalField: 'org_name',
    patterns: [/org.?name/i, /organization/i, /company/i, /account.?name/i, /household/i],
  },
  { canonicalObject: 'constituent', canonicalField: 'address_city', patterns: [/city/i] },
  {
    canonicalObject: 'constituent',
    canonicalField: 'address_state',
    patterns: [/state/i, /province/i],
  },
  { canonicalObject: 'constituent', canonicalField: 'address_zip', patterns: [/zip/i, /postal/i] },
  {
    canonicalObject: 'constituent',
    canonicalField: 'notes_summary',
    patterns: [/note/i, /comment/i, /description/i],
  },
  {
    canonicalObject: 'gift',
    canonicalField: 'amount',
    patterns: [/amount/i, /gift.?amount/i, /total.?amt/i],
  },
  { canonicalObject: 'gift', canonicalField: 'currency', patterns: [/currency/i] },
  {
    canonicalObject: 'gift',
    canonicalField: 'created_at',
    patterns: [/date/i, /close.?date/i, /received.?date/i, /gift.?date/i],
  },
  { canonicalObject: 'gift', canonicalField: 'campaign', patterns: [/campaign/i] },
  { canonicalObject: 'gift', canonicalField: 'appeal', patterns: [/appeal/i] },
  { canonicalObject: 'gift', canonicalField: 'fund', patterns: [/fund/i] },

  // ── Delivery-half matchers ─────────────────────────────────────────────────
  //
  // These are ONLY reachable when the caller scopes the preview to an entity.
  // Left unscoped, `/first.?name/` on a client export would resolve to
  // `constituent.first_name`, because matching is first-wins over a flat list
  // and the donor matchers are declared above. A silently misrouted column is
  // worse than an unmapped one, so a delivery connector must say which entity it
  // is describing. See `previewFieldMappings`.
  {
    canonicalObject: 'client',
    canonicalField: 'first_name',
    patterns: [/first.?name/i, /given.?name/i],
  },
  { canonicalObject: 'client', canonicalField: 'last_name', patterns: [/last.?name/i, /surname/i] },
  {
    canonicalObject: 'client',
    canonicalField: 'external_id',
    patterns: [/personal.?id/i, /client.?id/i, /participant.?id/i],
  },
  {
    canonicalObject: 'client',
    canonicalField: 'veteran_status',
    patterns: [/veteran/i],
  },
  {
    canonicalObject: 'service_episode',
    canonicalField: 'entry_date',
    patterns: [/entry.?date/i, /enroll(ment)?.?date/i, /admit/i],
  },
  {
    canonicalObject: 'service_episode',
    canonicalField: 'exit_date',
    patterns: [/exit.?date/i, /discharge/i],
  },
  {
    canonicalObject: 'service_episode',
    canonicalField: 'exit_destination',
    patterns: [/destination/i],
  },
  {
    canonicalObject: 'service_episode',
    canonicalField: 'household_external_id',
    patterns: [/household/i, /family.?id/i],
  },
  {
    canonicalObject: 'service_delivery',
    canonicalField: 'delivered_on',
    patterns: [/date.?provided/i, /service.?date/i, /distribut(ed|ion).?date/i],
  },
  {
    canonicalObject: 'service_delivery',
    canonicalField: 'quantity',
    patterns: [/quantity/i, /pounds/i, /\blbs?\b/i, /weight/i, /meals/i, /units/i],
  },
  {
    canonicalObject: 'service_delivery',
    canonicalField: 'unit',
    patterns: [/unit.?of.?measure/i, /\buom\b/i],
  },
  {
    canonicalObject: 'service_delivery',
    canonicalField: 'service_type',
    patterns: [/service.?type/i, /type.?provided/i, /record.?type/i],
  },
  {
    canonicalObject: 'outcome_measure',
    canonicalField: 'collection_stage',
    patterns: [/collection.?stage/i, /data.?collection/i],
  },
  {
    canonicalObject: 'volunteer_shift',
    canonicalField: 'hours_logged',
    patterns: [/hours/i, /time.?served/i],
  },
  {
    canonicalObject: 'volunteer_shift',
    canonicalField: 'starts_at',
    patterns: [/shift.?start/i, /start.?time/i],
  },
  {
    canonicalObject: 'volunteer_shift',
    canonicalField: 'ends_at',
    patterns: [/shift.?end/i, /end.?time/i],
  },
  {
    canonicalObject: 'gift',
    canonicalField: 'payment_method',
    patterns: [/payment/i, /method/i, /check/i],
  },
  { canonicalObject: 'gift', canonicalField: 'deductible_amount', patterns: [/deductible/i] },
  { canonicalObject: 'gift', canonicalField: 'deposited_amount', patterns: [/deposit/i] },
  { canonicalObject: 'gift', canonicalField: 'received_date', patterns: [/received.?date/i] },
];
