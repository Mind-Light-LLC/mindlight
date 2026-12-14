import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AlertTriangle } from 'lucide-react';
import { integrationsApi, listDonationCredits, type DonationCreditRow } from '@api';
import { orgLocalDate } from '@lib/orgLocalDate';
import { useToast } from '@components/ui/Toast';
import { typography, radius } from '@styles/tokens';
import { DONOR_WORKSPACE_TOKENS } from './donorWorkspaceTokens';
import { GlassSheet } from '@components/ui/glass';
import { useDataList } from '@components/ui/dataList';
import { useDonorList } from './hooks/useDonorList';
import { useFiscalYearStartMonth } from './donor-segment-builder/useFiscalYearStartMonth';
import { matchesStoredSegment } from './donor-segment-chips/segmentMatch';
import CRMToolbar from './components/crm/CRMToolbar';
import CRMFilters from './components/crm/CRMFilters';
import CRMTable from './components/crm/CRMTable';
import {
  DONOR_COLUMNS,
  DONOR_PAGE_SIZE,
  type DirectoryDonorRow,
  type DonorSortKey,
} from './components/crm/crmColumns';
import DonorEmptyState from './components/crm/DonorEmptyState';
import DonorProfilePanel from './donor-profile';
import HouseholdDirectory from './donor-households';

/** Shared style for the two red "Retry" affordances in this surface. */
const RETRY_BUTTON_STYLE = {
  background: 'none',
  border: `1px solid rgba(239, 68, 68, 0.35)`,
  borderRadius: radius.pill,
  color: DONOR_WORKSPACE_TOKENS.danger,
  fontFamily: 'inherit',
  fontSize: typography.sm,
  fontWeight: typography.bold,
  padding: '0.25rem 0.7rem',
  cursor: 'pointer',
};

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────
// `segmentFilters` is a stored donor-segment definition applied on TOP of the
// table's own search/source/sort filtering (which stays fully intact); null =
// no segment ("All"). It layers, it does not replace.
const DonorCRMTable = ({
  donations = [],
  nonprofitId,
  onImportCSV,
  onRefresh,
  segmentFilters = null,
}) => {
  const {
    donors,
    loading,
    error: donorListError,
    filteredDonors,
    sourceBreakdown,
    searchQuery,
    setSearchQuery,
    sourceFilter,
    setSourceFilter,
  } = useDonorList(nonprofitId, donations);

  // The org's fiscal year start month, so a saved LYBUNT/SYBUNT chip is
  // evaluated against the year the board reviews rather than a silent
  // calendar-year default. Soft-fails to January (calendar year).
  const fiscalYearStartMonth = useFiscalYearStartMonth(nonprofitId);

  const toast = useToast();
  const [syncing, setSyncing] = useState(false);
  const [sfConnected, setSfConnected] = useState(false);
  // Salesforce connection check failure, surfaced instead of swallowed.
  const [sfError, setSfError] = useState<string | null>(null);
  const [selectedDonor, setSelectedDonor] = useState(null);
  // Directory VIEW MODE, not a destination. Off by default, so the Directory is
  // byte-for-byte what it was; on, households collapse into one row each and
  // HouseholdDirectory renders in place of the flat table.
  const [groupHouseholds, setGroupHouseholds] = useState(false);
  const [donationCredits, setDonationCredits] = useState<DonationCreditRow[]>([]);

  useEffect(() => {
    if (!nonprofitId) {
      setDonationCredits([]);
      return undefined;
    }
    let cancelled = false;
    void listDonationCredits(nonprofitId)
      .then((res) => {
        if (!cancelled && !res.error) setDonationCredits(res.data);
      })
      .catch(() => {
        if (!cancelled) setDonationCredits([]);
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const creditsByContactAndDonation = useMemo(() => {
    const byContact = new Map<string, DonationCreditRow>();
    const byDonation = new Map<string, DonationCreditRow>();
    for (const credit of donationCredits) {
      if (credit.deleted_at) continue;
      if (credit.crm_contact_id && !byContact.has(credit.crm_contact_id)) {
        byContact.set(credit.crm_contact_id, credit);
      }
      if (credit.donation_id && !byDonation.has(credit.donation_id)) {
        byDonation.set(credit.donation_id, credit);
      }
    }
    return { byContact, byDonation };
  }, [donationCredits]);

  // Check Salesforce connection status
  const checkSalesforce = useCallback(() => {
    if (!nonprofitId) return;
    setSfError(null);
    integrationsApi
      .getSalesforceConnection(nonprofitId)
      .then((res) => setSfConnected((res.data?.length || 0) > 0))
      .catch(() => {
        setSfError('Could not check your Salesforce connection.');
      });
  }, [nonprofitId]);

  useEffect(() => {
    checkSalesforce();
  }, [checkSalesforce]);

  // Layer the active saved segment on top of the table's own filters, and
  // attach universal CRM hard/soft credit attribution when present.
  const displayedDonors = useMemo(() => {
    const base = segmentFilters
      ? filteredDonors.filter((d) =>
          matchesStoredSegment(d, segmentFilters, { fiscalYearStartMonth }),
        )
      : filteredDonors;

    const { byContact, byDonation } = creditsByContactAndDonation;
    if (byContact.size === 0 && byDonation.size === 0) return base;

    return base.map((donor: DirectoryDonorRow) => {
      if (donor.creditType) return donor;
      const fromContact = donor.crmContactId ? byContact.get(donor.crmContactId) : undefined;
      const fromDonation =
        fromContact ??
        (donor.donationIds ?? [])
          .map((id) => (typeof id === 'string' ? byDonation.get(id) : undefined))
          .find((credit): credit is DonationCreditRow => Boolean(credit));
      if (!fromDonation) return donor;
      return {
        ...donor,
        creditType: fromDonation.credit_type,
        creditReason: fromDonation.credit_reason,
        matchParentDonationId: fromDonation.match_parent_donation_id,
      };
    });
  }, [filteredDonors, segmentFilters, fiscalYearStartMonth, creditsByContactAndDonation]);

  // Sort and page through the one list model. The state lives here rather than
  // in CRMTable because the household mode below shares it: toggling grouping
  // must not reset the column the directory is sorted on. Opens largest first,
  // as the directory always has.
  const list = useDataList<DirectoryDonorRow, DonorSortKey>({
    rows: displayedDonors,
    columns: DONOR_COLUMNS,
    pageSize: DONOR_PAGE_SIZE,
    initialSort: { by: 'total', dir: 'desc' },
  });
  const { setPage } = list;

  // A segment change can shrink the list past the current page; snap to the top.
  useEffect(() => {
    setPage(0);
  }, [segmentFilters, setPage]);

  // Grouped rows carry a donor_key, not the aggregate object, so opening a
  // member's profile resolves the key back to the same donor the flat table
  // would have handed over. One profile sheet serves both modes.
  const selectDonorByKey = useCallback(
    (donorKey) => {
      const donor = donors.find((d) => d.id === donorKey);
      if (donor) setSelectedDonor(donor);
    },
    [donors],
  );

  // ── Salesforce Sync ───────────────────────────────────────────────
  // The outcome goes through the receipt door (DR-007) rather than the inline
  // banner this surface used to own. Retry is the same Sync button.
  const handleSalesforceSync = async () => {
    setSyncing(true);
    try {
      const { data, error } = await integrationsApi.salesforceSync({
        nonprofitId,
        fullSync: false,
      });
      if (error) throw error;
      const synced = data?.synced ?? {};
      toast.success(
        `Synced ${synced.contacts || 0} contacts, ${synced.donations || 0} donations, ${synced.campaigns || 0} campaigns`,
      );
      if (onRefresh) onRefresh();
    } catch (e) {
      toast.error(`Salesforce sync failed: ${e.message}`);
    } finally {
      setSyncing(false);
    }
  };

  // ── CSV Export ────────────────────────────────────────────────────
  const handleExport = () => {
    const headers = [
      'Name',
      'Email',
      'Phone',
      'Total Given',
      'Gift Count',
      'Avg Gift',
      'First Gift',
      'Last Gift',
      'Source',
      'Campaigns',
    ];
    const rows = displayedDonors.map((d) => [
      d.name,
      d.email,
      d.phone,
      d.totalGiven.toFixed(2),
      d.giftCount,
      d.avgGift.toFixed(2),
      d.firstGift ? new Date(d.firstGift).toLocaleDateString() : '',
      d.lastGift ? new Date(d.lastGift).toLocaleDateString() : '',
      d.sources.join(', '),
      d.campaigns.join(', '),
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `donors_export_${orgLocalDate()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasDonors = donors.length > 0;
  // Skeletons until the first response; the empty state renders only after a
  // confirmed empty result (foundation states rule).
  const showSkeletons = loading && !hasDonors;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* ── Header Row ─────────────────────────────────────────── */}
      <CRMToolbar
        donors={donors}
        filteredDonors={displayedDonors}
        sfConnected={sfConnected}
        syncing={syncing}
        handleSalesforceSync={handleSalesforceSync}
        onImportCSV={onImportCSV}
        handleExport={handleExport}
        groupHouseholds={groupHouseholds}
        onToggleGroupHouseholds={setGroupHouseholds}
      />

      {/* ── Salesforce connection error (was silently swallowed) ── */}
      {sfError && (
        <div
          role="alert"
          style={{
            padding: '0.7rem 1rem',
            borderRadius: radius.lg,
            border: `1px solid rgba(239, 68, 68, 0.25)`,
            background: 'rgba(239, 68, 68, 0.06)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: typography.base,
            color: DONOR_WORKSPACE_TOKENS.danger,
            fontWeight: typography.semibold,
          }}
        >
          <AlertTriangle size={15} aria-hidden />
          <span style={{ flex: 1 }}>{sfError}</span>
          <button type="button" onClick={checkSalesforce} style={RETRY_BUTTON_STYLE}>
            Retry
          </button>
        </div>
      )}

      {hasDonors || showSkeletons || donorListError ? (
        <>
          {/* ── Source Filter Chips + Search ────────────────────────── */}
          <CRMFilters
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            setPage={setPage}
            sourceFilter={sourceFilter}
            setSourceFilter={setSourceFilter}
            donors={donors}
            sourceBreakdown={sourceBreakdown}
          />

          {/* ── Directory list ─────────────────────────────────────── */}
          {groupHouseholds ? (
            <HouseholdDirectory
              nonprofitId={nonprofitId}
              donations={donations}
              allDonors={donors}
              visibleDonors={displayedDonors}
              sort={list.sort}
              onToggleSort={list.onToggleSort}
              onSelectDonorKey={selectDonorByKey}
            />
          ) : (
            <CRMTable
              list={list}
              searchQuery={searchQuery}
              sourceFilter={sourceFilter}
              setSelectedDonor={setSelectedDonor}
              loading={showSkeletons}
              error={donorListError}
            />
          )}
        </>
      ) : (
        <DonorEmptyState onImportCSV={onImportCSV} />
      )}

      {/* ── Donor profile as a side sheet (CSS-responsive, focus-trapped) ── */}
      <GlassSheet
        open={Boolean(selectedDonor)}
        onClose={() => setSelectedDonor(null)}
        aria-label={
          selectedDonor ? `Donor profile: ${selectedDonor.name || 'Anonymous'}` : 'Donor profile'
        }
        data-testid="donor-profile-sheet"
        style={{ width: 'min(720px, 100%)' }}
      >
        {selectedDonor && (
          <DonorProfilePanel
            donor={selectedDonor}
            donations={donations}
            onBack={() => setSelectedDonor(null)}
            nonprofitId={nonprofitId}
          />
        )}
      </GlassSheet>
    </div>
  );
};

export default DonorCRMTable;
