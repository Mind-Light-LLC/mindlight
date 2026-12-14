import { useState, useEffect, useMemo } from 'react';
import { listCrmContacts, type DonationCreditReason, type DonationCreditType } from '@api';
import { scoreDonorList } from '@lib/algorithms/affinityScoring';

interface DonorAggregate {
  id: string;
  donationIds: unknown[];
  latestUnthankedDonationId?: unknown;
  latestUnthankedGiftAt?: string | null;
  name: string;
  email: string;
  phone: string;
  totalGiven: number;
  giftCount: number;
  firstGift: string | null;
  lastGift: string | null;
  campaigns: Set<string>;
  sources: Set<string>;
  salesforceId: string | null;
  notes: string;
  crmContactId?: string;
  lglConstituentId?: string;
  firstName?: string;
  lastName?: string;
  addressLine1?: string;
  addressCity?: string;
  addressState?: string;
  addressZip?: string;
  donorType?: string;
  orgName?: string;
  updatedAt?: string;
  creditType?: DonationCreditType | null;
  creditReason?: DonationCreditReason | null;
  matchParentDonationId?: string | null;
}

/**
 * The date a gift was actually received. `created_at` is the ROW INSERT time,
 * which for imported history is the day of the import, not the gift; every
 * donor was reading "last gift 5 days ago" because five days ago was when the
 * rows were inserted. `received_date` is the truth when present.
 */
const giftDate = (d: { received_date?: unknown; created_at?: unknown }): string | null => {
  const v = d.received_date || d.created_at;
  return typeof v === 'string' && v ? v : null;
};

/** Donor identity keys are normalized: case and whitespace never split a person. */
const normEmail = (e: unknown): string => (typeof e === 'string' ? e.trim().toLowerCase() : '');
const normName = (n: unknown): string => (typeof n === 'string' ? n.trim().toLowerCase() : '');

export function useDonorList(nonprofitId, donations) {
  const [crmContacts, setCrmContacts] = useState([]);
  // True until the first crm_contacts response lands, so surfaces can render
  // skeletons instead of flashing an empty state on first paint.
  const [loading, setLoading] = useState(true);
  // Set when the crm_contacts read fails. Surfaces must render this as a
  // failed read, never as "no donors": that is how a transient outage teaches
  // an org it has an empty list.
  const [error, setError] = useState<string | null>(null);
  // True when the contact read hit its ceiling, so a surface can SAY the list
  // is partial rather than presenting a subset as the whole donor base.
  const [contactsTruncated, setContactsTruncated] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');

  // Fetch CRM contacts (LGL constituents, etc.) through the paged @api reader.
  //
  // This used to be an inline `.from('crm_contacts').limit(10000)`. The limit
  // never applied: PostgREST caps the response server-side, so an org with
  // 4,168 contacts received exactly 1,000 rows, with no error and no way for
  // this hook to tell. `listCrmContacts` pages until a short page proves the
  // end and reports `truncated` when its own ceiling stops it first.
  useEffect(() => {
    if (!nonprofitId) {
      setError(null);
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    const fetchContacts = async () => {
      // @api never throws; a rejected read resolves as `{ error }`. Destructure
      // it, because a bare await here is how a failed read renders as an org
      // with no contacts.
      const { data, error: readError, truncated } = await listCrmContacts(nonprofitId);
      if (cancelled) return;
      if (readError) {
        console.error('[DonorCRM] Failed to fetch crm_contacts:', readError.message);
        setError(readError.message || 'Could not load contacts.');
        setCrmContacts([]);
        setContactsTruncated(false);
      } else {
        setError(null);
        setCrmContacts(data);
        setContactsTruncated(truncated);
      }
      setLoading(false);
    };
    fetchContacts();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  // Group donations by donor + merge CRM contacts.
  //
  // IDENTITY CONTRACT. Donations carry no donor_id/profile_id in practice, so
  // identity is derived: normalized email first, else normalized name. A CRM
  // contact matching either key ENRICHES the donation-derived donor instead of
  // materializing a second copy (the old exact-case email check let the same
  // human appear twice). A CRM contact with no gift rollups keeps null gift
  // dates: a contact imported N days ago must never render as "last gift N
  // days ago" with $0 lifetime, which is exactly what created_at fallbacks did.
  const donors = useMemo(() => {
    const map: Record<string, DonorAggregate> = {};
    // normalized full name -> map key, for CRM contacts without a usable email.
    const nameIndex: Record<string, string> = {};

    // 1. Process all donation records
    (donations || []).forEach((d) => {
      const emailKey = normEmail(d.donor_email);
      const displayName = d.donor_name || d.funder_name || '';
      const nameK = normName(displayName);
      const key = emailKey || (nameK ? `name:${nameK}` : 'anonymous');
      const when = giftDate(d);
      if (!map[key]) {
        map[key] = {
          id: key,
          donationIds: [],
          latestUnthankedDonationId: d.thanked_at ? null : d.id,
          latestUnthankedGiftAt: d.thanked_at ? null : when,
          name: displayName,
          email: typeof d.donor_email === 'string' ? d.donor_email.trim() : '',
          phone: d.donor_phone || '',
          totalGiven: 0,
          giftCount: 0,
          firstGift: when,
          lastGift: when,
          campaigns: new Set(),
          sources: new Set(),
          salesforceId: d.salesforce_contact_id || null,
          notes: d.message || '',
        };
      }
      if (nameK && !nameIndex[nameK]) nameIndex[nameK] = key;
      const donor = map[key];
      donor.donationIds.push(d.id);
      if (
        !d.thanked_at &&
        (!donor.latestUnthankedGiftAt ||
          (when && new Date(when) > new Date(donor.latestUnthankedGiftAt)))
      ) {
        donor.latestUnthankedDonationId = d.id;
        donor.latestUnthankedGiftAt = when;
      }
      donor.totalGiven += parseFloat(d.amount || 0);
      donor.giftCount += 1;
      if (when && (!donor.firstGift || new Date(when) < new Date(donor.firstGift))) {
        donor.firstGift = when;
      }
      if (when && (!donor.lastGift || new Date(when) > new Date(donor.lastGift))) {
        donor.lastGift = when;
      }
      if (d.campaign) donor.campaigns.add(d.campaign);

      const source =
        d.source ||
        d.integration_source ||
        (d.salesforce_opportunity_id
          ? 'salesforce'
          : d.stripe_payment_intent_id
            ? 'stripe'
            : 'mindlight');
      donor.sources.add(source);
      if (d.salesforce_contact_id) donor.salesforceId = d.salesforce_contact_id;

      const rawCreditType = d.credit_type ?? d.creditType;
      if (rawCreditType === 'hard' || rawCreditType === 'soft') {
        donor.creditType = rawCreditType;
        const rawReason = d.credit_reason ?? d.creditReason;
        if (typeof rawReason === 'string' && rawReason) {
          donor.creditReason = rawReason as DonationCreditReason;
        }
        const rawMatchParent = d.match_parent_donation_id ?? d.matchParentDonationId;
        if (typeof rawMatchParent === 'string' && rawMatchParent) {
          donor.matchParentDonationId = rawMatchParent;
        }
      }
    });

    // 2. Merge CRM contacts
    crmContacts.forEach((c) => {
      const fullName = `${c.first_name || ''} ${c.last_name || ''}`.trim();
      const isPlaceholderEmail = c.email && c.email.includes('@mindlight.local');
      const realEmail = isPlaceholderEmail ? '' : normEmail(c.email);

      // Same human already aggregated from donations? Enrich that entry with
      // the CRM identity (address, type, ids) rather than duplicating the row.
      const matchKey =
        (realEmail && map[realEmail] ? realEmail : '') ||
        (normName(fullName) ? nameIndex[normName(fullName)] || '' : '');
      if (matchKey && map[matchKey]) {
        const donor = map[matchKey];
        donor.crmContactId = c.id;
        donor.lglConstituentId = c.lgl_constituent_id;
        if (!donor.name) donor.name = fullName;
        if (!donor.email && realEmail) donor.email = c.email || '';
        if (!donor.phone) donor.phone = c.phone || '';
        donor.firstName = c.first_name || '';
        donor.lastName = c.last_name || '';
        donor.addressLine1 = c.address_line1 || '';
        donor.addressCity = c.address_city || '';
        donor.addressState = c.address_state || '';
        donor.addressZip = c.address_zip || '';
        donor.donorType = c.donor_type || 'individual';
        donor.orgName = c.org_name || '';
        donor.updatedAt = c.updated_at;
        if (c.lgl_constituent_id) donor.sources.add('little_green_light');
        return;
      }

      const uniqueKey = `crm_${c.lgl_constituent_id || c.id}`;
      if (!map[uniqueKey]) {
        map[uniqueKey] = {
          id: uniqueKey,
          donationIds: [],
          latestUnthankedDonationId: null,
          latestUnthankedGiftAt: null,
          name: fullName || 'Unknown',
          email: realEmail ? c.email || '' : '',
          phone: c.phone || '',
          totalGiven: parseFloat(c.total_given || 0),
          giftCount: c.gift_count || 0,
          // HONESTY: only real rollup dates. A null here means "no recorded
          // gift date", which downstream renders as such; the contact's
          // created_at is an import timestamp, not a gift.
          firstGift: c.first_gift_date || null,
          lastGift: c.last_gift_date || null,
          campaigns: new Set(),
          sources: new Set([c.lgl_constituent_id ? 'little_green_light' : 'mindlight']),
          salesforceId: null,
          notes: [c.address_city, c.address_state].filter(Boolean).join(', '),
          crmContactId: c.id,
          lglConstituentId: c.lgl_constituent_id,
          firstName: c.first_name || '',
          lastName: c.last_name || '',
          addressLine1: c.address_line1 || '',
          addressCity: c.address_city || '',
          addressState: c.address_state || '',
          addressZip: c.address_zip || '',
          donorType: c.donor_type || 'individual',
          orgName: c.org_name || '',
          updatedAt: c.updated_at,
        };
      }
    });

    const donorList = Object.values(map).map((d) => ({
      ...d,
      campaigns: d.campaigns instanceof Set ? [...d.campaigns] : d.campaigns,
      sources: d.sources instanceof Set ? [...d.sources] : d.sources,
      avgGift: d.giftCount > 0 ? d.totalGiven / d.giftCount : 0,
    }));

    return scoreDonorList(donorList);
  }, [donations, crmContacts]);

  // Filter. Sorting and paging moved to the DataList model the directory owns
  // (D1.4b): this hook used to sort in place here, which also reordered
  // `donors` itself whenever no filter was active.
  const filteredDonors = useMemo(() => {
    let result = donors;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (d) =>
          (d.name || '').toLowerCase().includes(q) ||
          (d.email || '').toLowerCase().includes(q) ||
          d.campaigns.some((c) => c.toLowerCase().includes(q)),
      );
    }

    if (sourceFilter !== 'all') {
      result = result.filter((d) => d.sources.includes(sourceFilter));
    }

    return result;
  }, [donors, searchQuery, sourceFilter]);

  const sourceBreakdown = useMemo(() => {
    const counts = {};
    donors.forEach((d) => {
      d.sources.forEach((s) => {
        counts[s] = (counts[s] || 0) + 1;
      });
    });
    return counts;
  }, [donors]);

  return {
    donors,
    loading,
    error,
    contactsTruncated,
    filteredDonors,
    sourceBreakdown,
    searchQuery,
    setSearchQuery,
    sourceFilter,
    setSourceFilter,
  };
}
