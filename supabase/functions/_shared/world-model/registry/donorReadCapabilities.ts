import {
  computeContactRfm,
  type ContactRow,
  type DonationRow,
  linkDonationsToContacts,
} from '../../donorRfm/aggregate.ts';
import { clampLimit, fmtDate } from './helpers.ts';
import type { Capability, CapabilityHandler } from './types.ts';
import { DEFAULT_MAX_ROWS_PER_TURN } from './egressBudget.ts';

type DonorSummary = {
  contactId: string;
  name: string;
  donorType: string | null;
  totalGiven: number;
  giftCount: number;
  firstGiftDate: string | null;
  lastGiftDate: string | null;
  sourceSystem: string | null;
  updatedAt: string | null;
};

type LoadedDonation = DonationRow & {
  sourceSystem: string | null;
};

type LoadedContact = ContactRow & {
  sourceSystem: string | null;
  updatedAt: string | null;
};

const DONATION_SELECT =
  'id, donor_email, donor_name, amount, created_at, is_anonymous, integration_source, source';
const CONTACT_SELECT =
  'id, email, first_name, last_name, org_name, donor_type, entity_type, created_at, updated_at, source_updated_at, connector_id, lgl_constituent_id, salesforce_contact_id, quickbooks_customer_id, stripe_customer_id';

function cleanStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : null;
}

function contactSource(row: Record<string, unknown>): string | null {
  if (cleanStr(row.lgl_constituent_id)) return 'little_green_light';
  if (cleanStr(row.salesforce_contact_id)) return 'salesforce';
  if (cleanStr(row.quickbooks_customer_id)) return 'quickbooks';
  if (cleanStr(row.stripe_customer_id)) return 'stripe';
  return cleanStr(row.connector_id);
}

function displayName(contact: ContactRow): string {
  const orgName = (contact.org_name ?? '').trim();
  const first = (contact.first_name ?? '').trim();
  const last = (contact.last_name ?? '').trim();
  const fullName = [first, last].filter(Boolean).join(' ').trim();
  return orgName || fullName || 'Unnamed donor';
}

function toLoadedDonation(raw: unknown): LoadedDonation {
  const row = raw as Record<string, unknown>;
  return {
    id: String(row.id ?? ''),
    donor_email: typeof row.donor_email === 'string' ? row.donor_email : null,
    donor_name: typeof row.donor_name === 'string' ? row.donor_name : null,
    amount:
      typeof row.amount === 'number' || typeof row.amount === 'string' || row.amount === null
        ? row.amount
        : null,
    created_at: typeof row.created_at === 'string' ? row.created_at : null,
    is_anonymous: typeof row.is_anonymous === 'boolean' ? row.is_anonymous : null,
    sourceSystem: cleanStr(row.integration_source) ?? cleanStr(row.source),
  };
}

function toLoadedContact(raw: unknown): LoadedContact {
  const row = raw as Record<string, unknown>;
  return {
    id: String(row.id ?? ''),
    email: typeof row.email === 'string' ? row.email : null,
    first_name: typeof row.first_name === 'string' ? row.first_name : null,
    last_name: typeof row.last_name === 'string' ? row.last_name : null,
    org_name: typeof row.org_name === 'string' ? row.org_name : null,
    donor_type: typeof row.donor_type === 'string' ? row.donor_type : null,
    entity_type: typeof row.entity_type === 'string' ? row.entity_type : null,
    created_at: typeof row.created_at === 'string' ? row.created_at : null,
    sourceSystem: contactSource(row),
    updatedAt: cleanStr(row.updated_at) ?? cleanStr(row.source_updated_at),
  };
}

function buildSummaries(donations: LoadedDonation[], contacts: LoadedContact[]): DonorSummary[] {
  const linkage = linkDonationsToContacts(donations, contacts);
  const donationsById = new Map(donations.map((donation) => [donation.id, donation]));
  const giftSourceByContact = new Map<string, string>();
  const pairs = linkage.links
    .map((link) => {
      const donation = donationsById.get(link.donation_id);
      if (!donation || !link.contact_id) return null;
      if (donation.sourceSystem && !giftSourceByContact.has(link.contact_id)) {
        giftSourceByContact.set(link.contact_id, donation.sourceSystem);
      }
      return { donation, contact_id: link.contact_id };
    })
    .filter((pair): pair is { donation: LoadedDonation; contact_id: string } => pair !== null);
  const rfmByContact = computeContactRfm(pairs);

  return contacts
    .map((contact) => {
      const rfm = rfmByContact.get(contact.id);
      if (!rfm || rfm.gift_count <= 0) return null;
      return {
        contactId: contact.id,
        name: displayName(contact),
        donorType: contact.donor_type,
        totalGiven: rfm.total_given,
        giftCount: rfm.gift_count,
        firstGiftDate: rfm.first_gift_date,
        lastGiftDate: rfm.last_gift_date,
        sourceSystem: contact.sourceSystem ?? giftSourceByContact.get(contact.id) ?? null,
        updatedAt: contact.updatedAt,
      };
    })
    .filter((summary): summary is DonorSummary => summary !== null);
}

/**
 * Rows either donor table may yield to ONE summary read.
 *
 * This was 5000 per table, which for essentially every organization on the
 * platform is "the whole donor list" plus "the whole contact list" in a single
 * capability call. Nothing downstream needed that: the summaries are aggregated
 * and then capped to 25 rows before the model sees them, so the other 4975 rows
 * crossed the trust boundary, were held in function memory, and were discarded.
 *
 * Pinned at half of `DEFAULT_MAX_ROWS_PER_TURN` on purpose, so no single query
 * can spend a whole turn's egress budget by itself and the two reads above can
 * both run before the breaker is even in play. If this constant is ever raised
 * past the turn ceiling, the breaker will refuse this capability's own first
 * call, which is a loud failure rather than a silent widening.
 */
const DONOR_SCAN_CAP = Math.floor(DEFAULT_MAX_ROWS_PER_TURN / 2);

async function loadDonorSummaries(
  ctx: Parameters<CapabilityHandler>[1],
): Promise<
  { ok: true; summaries: DonorSummary[]; scanComplete: boolean } | { ok: false; error: string }
> {
  const [donationsRes, contactsRes] = await Promise.all([
    ctx.db
      .from('donations')
      .select(DONATION_SELECT)
      .eq('nonprofit_id', ctx.nonprofitId!)
      .eq('status', 'completed')
      .limit(DONOR_SCAN_CAP),
    ctx.db
      .from('crm_contacts')
      .select(CONTACT_SELECT)
      .eq('nonprofit_id', ctx.nonprofitId!)
      .limit(DONOR_SCAN_CAP),
  ]);

  if (donationsRes.error) {
    return { ok: false, error: 'Failed to load donor gifts' };
  }
  if (contactsRes.error) {
    return { ok: false, error: 'Failed to load donor records' };
  }

  const donations = Array.isArray(donationsRes.data)
    ? donationsRes.data.map((row) => toLoadedDonation(row))
    : [];
  const contacts = Array.isArray(contactsRes.data)
    ? contactsRes.data.map((row) => toLoadedContact(row))
    : [];
  // A scan that filled DONOR_SCAN_CAP left gifts behind, so every donor's total
  // and the donor count are lower bounds, not facts (RV5).
  const scanComplete = donations.length < DONOR_SCAN_CAP && contacts.length < DONOR_SCAN_CAP;
  return { ok: true, summaries: buildSummaries(donations, contacts), scanComplete };
}

const listTopDonorsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 10);
  const loaded = await loadDonorSummaries(ctx);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  const donors = loaded.summaries
    .sort((a, b) => b.totalGiven - a.totalGiven || b.giftCount - a.giftCount)
    .slice(0, limit);
  const coverage = donorCoverage(
    donors.length,
    loaded.summaries.length,
    loaded.scanComplete,
    limit,
  );

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      count: donors.length,
      returnedCount: coverage.returnedCount,
      totalCount: coverage.totalCount,
      isPartialSample: coverage.isPartialSample,
      authoritativeTotalTool: coverage.authoritativeTotalTool,
      donors,
      coverage,
    },
    provenance: {
      source: 'donations,crm_contacts',
      asOf: new Date().toISOString(),
    },
  };
};

/**
 * Coverage for a ranked donor list (RV5): `total` / `totalCount` is how many
 * donors match, known only when the gift scan was complete; `isPartialSample`
 * marks whenever rows were omitted by `limit` or by a capped scan, pointing
 * org-wide giving questions to `get_giving_summary`.
 */
function donorCoverage(returned: number, matching: number, scanComplete: boolean, limit: number) {
  const complete = scanComplete && returned >= matching;
  const totalCount = scanComplete ? matching : null;
  return {
    complete,
    returned,
    returnedCount: returned,
    total: totalCount,
    totalCount,
    limit,
    isSample: !scanComplete,
    isPartialSample: !complete,
    authoritativeTotalTool: 'get_giving_summary' as const,
  };
}

const listLapsedDonorsHandler: CapabilityHandler = async (args, ctx) => {
  const limit = clampLimit(args.limit, 1, 25, 10);
  const lapsedAfterDays = clampLimit(args.lapsedAfterDays, 30, 1825, 365);
  const cutoff = new Date(Date.now() - lapsedAfterDays * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const loaded = await loadDonorSummaries(ctx);
  if (!loaded.ok) return { ok: false, error: loaded.error };
  const lapsed = loaded.summaries.filter(
    (donor) => donor.lastGiftDate !== null && donor.lastGiftDate < cutoff,
  );
  const donors = lapsed
    .sort((a, b) => (a.lastGiftDate ?? '').localeCompare(b.lastGiftDate ?? ''))
    .slice(0, limit)
    .map((donor) => ({
      ...donor,
      lapsedAfterDays,
      cutoffDate: fmtDate(cutoff),
    }));
  const coverage = donorCoverage(donors.length, lapsed.length, loaded.scanComplete, limit);

  return {
    ok: true,
    data: {
      nonprofitId: ctx.nonprofitId,
      count: donors.length,
      returnedCount: coverage.returnedCount,
      totalCount: coverage.totalCount,
      isPartialSample: coverage.isPartialSample,
      authoritativeTotalTool: coverage.authoritativeTotalTool,
      lapsedAfterDays,
      donors,
      coverage,
    },
    provenance: {
      source: 'donations,crm_contacts',
      asOf: new Date().toISOString(),
    },
  };
};

const listTopDonors: Capability = {
  name: 'list_top_donors',
  description:
    'Use when the user asks who their top donors are by completed giving. ' +
    'Returns donor name, totalGiven, giftCount, firstGiftDate, lastGiftDate. ' +
    'Does not return donor email, phone, address, or other contact details.',
  access: 'read',
  scope: 'workspace',
  domain: 'donors',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum donors to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Top donors by completed giving, without contact details.',
    fields: { count: { type: 'number' }, donors: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['donations'], requiresAuth: true },
  handler: listTopDonorsHandler,
  tags: ['donors', 'fundraising', 'rfm'],
};

const listLapsedDonors: Capability = {
  name: 'list_lapsed_donors',
  description:
    'Use when the user asks which donors have lapsed or have not given recently. ' +
    'Returns donor name, totalGiven, giftCount, firstGiftDate, lastGiftDate, and cutoffDate. ' +
    'Does not return donor email, phone, address, or other contact details.',
  access: 'read',
  scope: 'workspace',
  domain: 'donors',
  input: {
    type: 'object',
    properties: {
      limit: {
        type: 'integer',
        description: 'Maximum donors to return (1-25). Default 10.',
        minimum: 1,
        maximum: 25,
      },
      lapsedAfterDays: {
        type: 'integer',
        description: 'Days since last gift before a donor is lapsed. Default 365.',
        minimum: 30,
        maximum: 1825,
      },
    },
    required: [],
  },
  output: {
    type: 'object',
    description: 'Lapsed donors by last gift date, without contact details.',
    fields: { count: { type: 'number' }, donors: { type: 'array' } },
  },
  preconditions: { requiredEntities: ['donations'], requiresAuth: true },
  handler: listLapsedDonorsHandler,
  tags: ['donors', 'fundraising', 'rfm', 'lapsed'],
};

export const DONOR_READ_CAPABILITIES: readonly Capability[] = Object.freeze([
  listTopDonors,
  listLapsedDonors,
]);
