// ═══════════════════════════════════════════════════════════════════════════
// DONOR RFM AGGREGATE — pure, IO-free core for Slice 3 (linkage + backfill)
//
// Two pure functions the donor-rfm-backfill Edge worker composes:
//   - linkDonationsToContacts: donations[] + contacts[] -> per-donation match
//     of a crm_contacts.id (uuid), scoped to ONE nonprofit. Email primary
//     (case-insensitive), normalized-name fallback. First hit wins; no fuzzy.
//   - computeContactRfm: donations[] -> per-contact-id RFM rollup
//     (total_given, gift_count, first_gift_date, last_gift_date).
//
// Both are deterministic and side-effect-free so they can be unit-tested with a
// fake dataset (no network). The Edge function does the IO (load + UPDATE).
//
// Contract mirrors the existing UI grouping in
// src/features/donors/hooks/useDonorList.ts (key = donor_email || donor_name ||
// 'anonymous'), but promoted from a UI display key to a durable
// donations.crm_contact_id foreign key.
// ═══════════════════════════════════════════════════════════════════════════

/** Minimal shape of a donations row this core reads. */
export interface DonationRow {
  id: string;
  donor_email: string | null;
  donor_name: string | null;
  amount: number | string | null;
  created_at: string | null;
  is_anonymous: boolean | null;
}

/** Minimal shape of a crm_contacts row this core reads. */
export interface ContactRow {
  id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  org_name: string | null;
  donor_type: string | null;
  entity_type: string | null;
  created_at: string | null;
}

/** RFM rollup for a single contact. Dates are ISO calendar dates (YYYY-MM-DD). */
export interface ContactRfm {
  total_given: number;
  gift_count: number;
  first_gift_date: string | null;
  last_gift_date: string | null;
}

/** One donation's resolved match (or a miss). */
export interface LinkResult {
  donation_id: string;
  /** crm_contacts.id (uuid) or null when nothing matched. */
  contact_id: string | null;
  /** How the match was made. */
  method: 'email' | 'name' | 'none';
}

/** A single email that resolved to >1 contact within the nonprofit. */
export interface EmailCollision {
  email: string;
  /** Contact ids sharing this email, deterministically ordered. */
  contact_ids: string[];
  /** The one we picked (oldest created_at, then smallest id). */
  chosen_id: string;
}

export interface LinkageReport {
  links: LinkResult[];
  email_collisions: EmailCollision[];
  matched_by_email: number;
  matched_by_name: number;
  unmatched: number;
}

// ── normalization helpers ──────────────────────────────────────────────────

function normEmail(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function normName(value: string | null | undefined): string {
  // Collapse internal whitespace so "Jane   Doe" == "Jane Doe".
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function toAmount(value: number | string | null | undefined): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = parseFloat(String(value ?? ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Extract the calendar date (YYYY-MM-DD) from a timestamptz/date string, in
 * UTC. crm_contacts.first_gift_date / last_gift_date are DATE columns, so RFM
 * dates are stored day-resolution. Returns null for unparseable input.
 */
export function toGiftDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * Deterministic tie-break for contacts: oldest created_at first, then smallest
 * id. Missing created_at sorts last (a null date is "unknown age", never the
 * canonical oldest).
 */
function compareContactsOldestFirst(a: ContactRow, b: ContactRow): number {
  const at = a.created_at ? Date.parse(a.created_at) : Number.NaN;
  const bt = b.created_at ? Date.parse(b.created_at) : Number.NaN;
  const aValid = !Number.isNaN(at);
  const bValid = !Number.isNaN(bt);
  if (aValid && bValid && at !== bt) return at - bt;
  if (aValid !== bValid) return aValid ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Build the normalized full name for a contact. For organization-typed rows we
 * also expose org_name as an alternate key (donations.donor_name for an org
 * gift is usually the org's name, not a person's).
 */
function contactNameKeys(contact: ContactRow): string[] {
  const keys: string[] = [];
  const full = normName(`${contact.first_name ?? ''} ${contact.last_name ?? ''}`);
  if (full) keys.push(full);
  const isOrg =
    contact.entity_type === 'organization' ||
    (contact.donor_type ?? '').toLowerCase() === 'organization' ||
    (contact.donor_type ?? '').toLowerCase() === 'org';
  if (isOrg) {
    const org = normName(contact.org_name);
    if (org && !keys.includes(org)) keys.push(org);
  }
  return keys;
}

// ── linkage ─────────────────────────────────────────────────────────────────

/**
 * Link each donation to at most one crm_contacts.id within the SAME nonprofit.
 * The caller MUST pass donations + contacts already scoped to a single
 * nonprofit_id — this function does no nonprofit filtering.
 *
 * Match order (first hit wins):
 *   1. PRIMARY email (case-insensitive, trimmed): donations.donor_email ==
 *      contacts.email. On collision (>1 contact for an email) pick the
 *      deterministically-oldest and record the collision.
 *   2. FALLBACK name (only when donor_email is null/empty): exact normalized
 *      full-name equality (or org_name for org contacts). Lossy, never fuzzy.
 *
 * Skips name matching for anonymous donations and for donations with no usable
 * name. Unmatched donations get contact_id = null (no contact fabrication).
 */
export function linkDonationsToContacts(
  donations: DonationRow[],
  contacts: ContactRow[],
): LinkageReport {
  // Email index: normalized email -> contacts (sorted oldest-first).
  const emailIndex = new Map<string, ContactRow[]>();
  // Name index: normalized name -> first contact seen (oldest-first ordering
  // makes the winner deterministic).
  const nameIndex = new Map<string, ContactRow>();

  const sortedContacts = [...contacts].sort(compareContactsOldestFirst);

  for (const contact of sortedContacts) {
    const email = normEmail(contact.email);
    if (email) {
      const bucket = emailIndex.get(email);
      if (bucket) bucket.push(contact);
      else emailIndex.set(email, [contact]);
    }
    for (const nameKey of contactNameKeys(contact)) {
      if (!nameIndex.has(nameKey)) nameIndex.set(nameKey, contact);
    }
  }

  const email_collisions: EmailCollision[] = [];
  for (const [email, bucket] of emailIndex) {
    if (bucket.length > 1) {
      email_collisions.push({
        email,
        contact_ids: bucket.map((c) => c.id),
        chosen_id: bucket[0].id,
      });
    }
  }

  const links: LinkResult[] = [];
  let matched_by_email = 0;
  let matched_by_name = 0;
  let unmatched = 0;

  for (const donation of donations) {
    const email = normEmail(donation.donor_email);
    if (email) {
      const bucket = emailIndex.get(email);
      if (bucket && bucket.length > 0) {
        links.push({ donation_id: donation.id, contact_id: bucket[0].id, method: 'email' });
        matched_by_email += 1;
        continue;
      }
      // Had an email but no contact matched it -> do NOT fall through to name.
      links.push({ donation_id: donation.id, contact_id: null, method: 'none' });
      unmatched += 1;
      continue;
    }

    // No email -> name fallback (lower confidence).
    if (donation.is_anonymous === true) {
      links.push({ donation_id: donation.id, contact_id: null, method: 'none' });
      unmatched += 1;
      continue;
    }
    const nameKey = normName(donation.donor_name);
    if (nameKey) {
      const contact = nameIndex.get(nameKey);
      if (contact) {
        links.push({ donation_id: donation.id, contact_id: contact.id, method: 'name' });
        matched_by_name += 1;
        continue;
      }
    }
    links.push({ donation_id: donation.id, contact_id: null, method: 'none' });
    unmatched += 1;
  }

  return { links, email_collisions, matched_by_email, matched_by_name, unmatched };
}

// ── RFM rollup ──────────────────────────────────────────────────────────────

/**
 * Roll up RFM columns per contact id from the donations that linked to it.
 * Input is the set of (donation, contact_id) pairs the caller decided to
 * count. Only completed money should reach here — the caller filters status;
 * this core sums whatever it is handed.
 *
 * Returns a Map keyed by contact_id. Contacts with zero linked donations are
 * absent from the map (caller decides whether to zero them out).
 */
export function computeContactRfm(
  pairs: Array<{ donation: DonationRow; contact_id: string }>,
): Map<string, ContactRfm> {
  const out = new Map<string, ContactRfm>();

  for (const { donation, contact_id } of pairs) {
    let rfm = out.get(contact_id);
    if (!rfm) {
      rfm = { total_given: 0, gift_count: 0, first_gift_date: null, last_gift_date: null };
      out.set(contact_id, rfm);
    }
    rfm.total_given += toAmount(donation.amount);
    rfm.gift_count += 1;

    const giftDate = toGiftDate(donation.created_at);
    if (giftDate) {
      if (!rfm.first_gift_date || giftDate < rfm.first_gift_date) {
        rfm.first_gift_date = giftDate;
      }
      if (!rfm.last_gift_date || giftDate > rfm.last_gift_date) {
        rfm.last_gift_date = giftDate;
      }
    }
  }

  // Round money to cents to match numeric(12,2) storage.
  for (const rfm of out.values()) {
    rfm.total_given = Math.round(rfm.total_given * 100) / 100;
  }

  return out;
}
