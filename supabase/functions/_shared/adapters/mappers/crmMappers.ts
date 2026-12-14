/**
 * Provider -> canonical mappers for the Beta CRM/marketing wave. Each function
 * takes one raw provider API object and returns a canonical constituent or gift.
 * Pure and unit-tested (tests/connector-mappers.test.ts); field names encode the
 * providers' real API shapes and are the thing to confirm against a live account.
 */
import {
  type CanonicalConstituent,
  type CanonicalGift,
  type GiftDesignation,
  cents,
  designationList,
  id,
  money,
  rec,
  sourceRecord,
  str,
  tagList,
} from './canonical.ts';

/**
 * Fold a designation list into the flat fund / campaign / appeal a gift row
 * carries, WITHOUT losing the rest.
 *
 * The first designation populates the flat columns so existing consumers keep
 * working; the full list and an `is_split` flag travel alongside. Before this,
 * a gift split between a restricted program fund and general operating was
 * recorded entirely against whichever designation happened to sort first, which
 * lands directly on the restricted / unrestricted split.
 */
function foldDesignations(
  designations: GiftDesignation[] | undefined,
  fallback: Pick<CanonicalGift, 'fund' | 'campaign' | 'appeal'>,
): Pick<CanonicalGift, 'fund' | 'campaign' | 'appeal' | 'designations' | 'is_split'> {
  const first = designations?.[0];
  return {
    fund: first?.fund ?? fallback.fund,
    campaign: first?.campaign ?? fallback.campaign,
    appeal: first?.appeal ?? fallback.appeal,
    designations,
    is_split: (designations?.length ?? 0) > 1,
  };
}

function entity(first?: string, last?: string, org?: string): 'person' | 'organization' {
  return !first && !last && org ? 'organization' : 'person';
}

// ── HubSpot (CRM v3: object with a `properties` bag) ──────────────────────
export function mapHubspotContact(raw: unknown): CanonicalConstituent {
  const r = rec(raw);
  const p = rec(r.properties);
  const first = str(p.firstname);
  const last = str(p.lastname);
  const org = str(p.company);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id),
    entity_type: entity(first, last, org),
    first_name: first,
    last_name: last,
    email: str(p.email),
    phone: str(p.phone),
    org_name: org,
    address_line1: str(p.address),
    address_city: str(p.city),
    address_state: str(p.state),
    address_zip: str(p.zip),
    source_updated_at: str(p.lastmodifieddate),
  };
}

export function mapHubspotDeal(raw: unknown): CanonicalGift {
  const r = rec(raw);
  const p = rec(r.properties);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id),
    amount: money(p.amount),
    status: str(p.dealstage),
    campaign: str(p.campaign_name) ?? str(p.campaign),
    received_date: str(p.closedate),
    source_updated_at: str(p.hs_lastmodifieddate),
  };
}

// ── Mailchimp (audience member; marketing, constituents only) ─────────────
export function mapMailchimpMember(raw: unknown): CanonicalConstituent {
  const r = rec(raw);
  const m = rec(r.merge_fields);
  const addr = rec(m.ADDRESS);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id) || id(r.email_address),
    entity_type: 'person',
    first_name: str(m.FNAME),
    last_name: str(m.LNAME),
    email: str(r.email_address),
    phone: str(m.PHONE),
    address_line1: str(addr.addr1),
    address_city: str(addr.city),
    address_state: str(addr.state),
    address_zip: str(addr.zip),
    tags: tagList(r.tags),
    source_updated_at: str(r.last_changed),
  };
}

// ── Blackbaud SKY (Raiser's Edge NXT) ─────────────────────────────────────
export function mapBlackbaudConstituent(raw: unknown): CanonicalConstituent {
  const r = rec(raw);
  const email = rec(r.email);
  const phone = rec(r.phone);
  const address = rec(r.address);
  const first = str(r.first);
  const last = str(r.last);
  const org = str(r.name);
  const isOrg = str(r.type)?.toLowerCase() === 'organization';
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id),
    entity_type: isOrg ? 'organization' : entity(first, last, org),
    first_name: first,
    last_name: last,
    name: str(r.name),
    email: str(email.address),
    phone: str(phone.number),
    org_name: isOrg ? org : undefined,
    address_line1: str(address.address_lines),
    address_city: str(address.city),
    address_state: str(address.state),
    address_zip: str(address.postal_code),
    source_updated_at: str(r.date_modified),
  };
}

export function mapBlackbaudGift(raw: unknown): CanonicalGift {
  const r = rec(raw);
  const amount = rec(r.amount);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id),
    amount: money(amount.value),
    status: str(r.gift_status),
    campaign: str(r.campaign_id),
    appeal: str(r.appeal_id),
    fund: str(r.fund_id),
    received_date: str(r.date),
    constituent_external_id: str(r.constituent_id),
    source_updated_at: str(r.date_modified),
  };
}

// ── Neon CRM (v2: account with individual/company sub-objects) ────────────
export function mapNeonAccount(raw: unknown): CanonicalConstituent {
  const r = rec(raw);
  const individual = rec(r.individualAccount);
  const company = rec(r.companyAccount);
  const contact = rec(individual.primaryContact);
  const addresses = Array.isArray(contact.addresses) ? contact.addresses : [];
  const addr = rec(addresses[0]);
  const stateProvince = rec(addr.stateProvince);
  const orgName = str(company.name);
  const first = str(contact.firstName);
  const last = str(contact.lastName);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.accountId),
    entity_type: orgName ? 'organization' : 'person',
    first_name: first,
    last_name: last,
    org_name: orgName,
    email: str(contact.email1) ?? str(company.email1),
    phone: str(contact.phone1),
    address_city: str(addr.city),
    address_state: str(stateProvince.code) ?? str(addr.state),
    address_zip: str(addr.zipCode),
  };
}

/**
 * Reshape a Neon `/v2/accounts` LIST item (flat: accountId, firstName, email,
 * companyName) into the nested shape mapNeonAccount expects from the account
 * DETAIL endpoint, so the tested mapper stays the single projection. A per-account
 * detail fetch is an N+1 we deliberately avoid on first sync; address fields that
 * only appear on the detail record are backfilled by a later incremental pass.
 */
export function reshapeNeonListAccount(raw: unknown): Record<string, unknown> {
  const a = rec(raw);
  const first = str(a.firstName);
  const last = str(a.lastName);
  const company = str(a.companyName);
  const isCompany = !!company && !first && !last;
  return {
    accountId: id(a.accountId) || id(a.id),
    individualAccount: isCompany
      ? undefined
      : { primaryContact: { firstName: first, lastName: last, email1: str(a.email) } },
    companyAccount: isCompany ? { name: company, email1: str(a.email) } : undefined,
  };
}

export function mapNeonDonation(raw: unknown): CanonicalGift {
  const r = rec(raw);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id),
    amount: money(r.amount),
    status: str(r.status),
    campaign: str(rec(r.campaign).name),
    fund: str(rec(r.fund).name),
    received_date: str(r.date),
    constituent_external_id: str(r.accountId),
  };
}

// ── Kindful (contacts + transactions; amounts in cents) ───────────────────
export function mapKindfulContact(raw: unknown): CanonicalConstituent {
  const r = rec(raw);
  const address = rec(r.address);
  const first = str(r.first_name);
  const last = str(r.last_name);
  const org = str(r.company_name) ?? str(r.name);
  const isOrg = str(r.type)?.toLowerCase() === 'organization';
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id),
    entity_type: isOrg ? 'organization' : entity(first, last, org),
    first_name: first,
    last_name: last,
    org_name: isOrg ? org : undefined,
    email: str(r.email),
    phone: str(r.phone),
    address_city: str(address.city),
    address_state: str(address.state),
    address_zip: str(address.postal_code),
    source_updated_at: str(r.updated_at),
  };
}

export function mapKindfulTransaction(raw: unknown): CanonicalGift {
  const r = rec(raw);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id),
    amount: cents(r.amount_in_cents),
    campaign: str(rec(r.campaign).name) ?? str(r.campaign_name),
    fund: str(rec(r.fund).name) ?? str(r.fund_name),
    received_date: str(r.created_at),
    constituent_external_id: str(r.contact_id),
  };
}

// ── Little Green Light ────────────────────────────────────────────────────
//
// The three mappers below replace hand-rolled row construction inside their
// adapters, which each dropped or truncated the designation and wrote the gift
// date into created_at. Field names follow each provider's documented gift
// shape and, like every mapper in this file, are the thing to confirm against a
// live account. Each reads more than one plausible name where the docs are
// ambiguous, so a shape difference degrades to a missing field rather than a
// wrong one.

export function mapLglGift(raw: unknown): CanonicalGift {
  const r = rec(raw);
  const designations = designationList(r.gift_allocations ?? r.allocations);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.id) || id(r.gift_id),
    amount: money(r.received_amount ?? r.amount),
    received_date: str(r.received_date) ?? str(r.date),
    gift_type: str(r.gift_type_name) ?? str(r.gift_type),
    deductible_amount: r.deductible_amount !== undefined ? money(r.deductible_amount) : undefined,
    constituent_external_id: str(r.constituent_id),
    source_updated_at: str(r.updated_at),
    ...foldDesignations(designations, {
      fund: str(r.fund_name) ?? str(r.fund),
      campaign: str(r.campaign_name) ?? str(r.campaign),
      appeal: str(r.appeal_name) ?? str(r.appeal),
    }),
  };
}

// ── Bloomerang ────────────────────────────────────────────────────────────

export function mapBloomerangTransaction(raw: unknown): CanonicalGift {
  const r = rec(raw);
  // Bloomerang is the one provider that definitely returns a designation array.
  // The adapter previously read Designations[0] and discarded the rest.
  const designations = designationList(r.Designations);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.Id),
    amount: money(r.Amount),
    received_date: str(r.Date),
    gift_type: str(r.Type),
    constituent_external_id: str(r.AccountId) ?? str(r.ConstituentId),
    ...foldDesignations(designations, {}),
  };
}

// ── DonorPerfect ──────────────────────────────────────────────────────────

export function mapDonorPerfectGift(raw: unknown): CanonicalGift {
  const r = rec(raw);
  return {
    source_record: sourceRecord(raw),
    external_id: id(r.gift_id),
    amount: money(r.amount),
    received_date: str(r.gift_date) ?? str(r.date),
    gift_type: str(r.gift_type),
    campaign: str(r.campaign),
    // DonorPerfect calls the fund dimension "solicit_code" / "gl_code" depending
    // on how the org configured it. Read both rather than dropping it, which is
    // what the adapter did before.
    fund: str(r.gl_code) ?? str(r.solicit_code) ?? str(r.fund),
    appeal: str(r.appeal),
    constituent_external_id: str(r.donor_id),
  };
}
