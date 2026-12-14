import React, { useMemo, useState } from 'react';
import type { SortState } from '@components/ui/dataList';
import type { DonorSortKey } from '../components/crm/crmColumns';
import {
  buildDirectoryEntries,
  indexGifts,
  sortEntries,
  toHouseholdDonor,
  type DirectoryDonorLike,
  type DonationLike,
  type RollupInput,
} from './householdModel';
import HouseholdEditorSheet from './HouseholdEditorSheet';
import HouseholdGroupedList from './HouseholdGroupedList';
import { useDonorHouseholds } from './useDonorHouseholds';
import type { SoftCreditGift } from './SoftCreditSection';

/**
 * The Directory's grouping mode, whole. Mounted by DonorCRMTable in place of the
 * flat table while the toolbar toggle is on, and mounted nowhere else, so the
 * ungrouped Directory carries none of this code and none of these queries.
 *
 * ROLLUPS READ THE FULL DONOR SET, ROWS READ THE FILTERED ONE. `allDonors` feeds
 * the arithmetic and `visibleDonors` decides what renders, so a household total
 * does not move when someone types in the search box.
 */

export interface HouseholdDirectoryProps {
  nonprofitId: string;
  /** Raw donation rows, the only source of any money or date figure here. */
  donations: DonationLike[];
  /** Every donor aggregate, filters ignored. Feeds rollups and the member picker. */
  allDonors: DirectoryDonorLike[];
  /** The donors the current search, source filter, and segment leave visible. */
  visibleDonors: DirectoryDonorLike[];
  /** The directory's one sort state, shared with the flat table so the toggle never resets it. */
  sort: SortState<DonorSortKey>;
  onToggleSort: (key: DonorSortKey) => void;
  onSelectDonorKey: (donorKey: string) => void;
}

export function HouseholdDirectory({
  nonprofitId,
  donations,
  allDonors,
  visibleDonors,
  sort,
  onToggleSort,
  onSelectDonorKey,
}: HouseholdDirectoryProps): JSX.Element {
  const { households, members, softCredits, loading, error, reload } = useDonorHouseholds(
    nonprofitId,
    true,
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetHouseholdId, setSheetHouseholdId] = useState<string | null>(null);

  const gifts = useMemo(() => indexGifts(donations), [donations]);

  const donorsByKey = useMemo(() => {
    const map = new Map<string, ReturnType<typeof toHouseholdDonor>>();
    for (const raw of allDonors) {
      const donor = toHouseholdDonor(raw);
      if (donor.id) map.set(donor.id, donor);
    }
    return map;
  }, [allDonors]);

  const rollupInput: RollupInput = useMemo(
    () => ({
      households: households.map((h) => ({
        id: h.id,
        name: h.name,
        primary_donor_key: h.primary_donor_key,
      })),
      members: members.map((m) => ({
        id: m.id,
        household_id: m.household_id,
        donor_key: m.donor_key,
        member_role: m.member_role,
      })),
      softCredits: softCredits.map((c) => ({
        id: c.id,
        donation_id: c.donation_id,
        donor_key: c.donor_key,
        amount: c.amount,
        credit_reason: c.credit_reason,
      })),
      donorsByKey,
      gifts,
    }),
    [households, members, softCredits, donorsByKey, gifts],
  );

  const entries = useMemo(
    () =>
      sortEntries(
        buildDirectoryEntries(visibleDonors.map(toHouseholdDonor), rollupInput),
        sort.by ?? 'total',
        sort.dir,
      ),
    [visibleDonors, rollupInput, sort.by, sort.dir],
  );

  /** Gift options for the soft-credit picker, most recent first. */
  const giftOptions: SoftCreditGift[] = useMemo(() => {
    const named = (donations || []).map((d) => {
      const id = typeof d.id === 'string' ? d.id : '';
      const gift = gifts.get(id);
      const row = d as DonationLike & { donor_name?: unknown };
      return {
        id,
        amount: gift?.amount ?? 0,
        date: gift?.date ?? null,
        donorName: typeof row.donor_name === 'string' ? row.donor_name : '',
      };
    });
    return named.filter((g) => g.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [donations, gifts]);

  return (
    <>
      <HouseholdGroupedList
        entries={entries}
        sort={sort}
        onToggleSort={onToggleSort}
        householdCount={households.length}
        loading={loading}
        error={error}
        onRetry={() => void reload()}
        onSelectDonorKey={onSelectDonorKey}
        onManageHousehold={(id) => {
          setSheetHouseholdId(id);
          setSheetOpen(true);
        }}
        onNewHousehold={() => {
          setSheetHouseholdId(null);
          setSheetOpen(true);
        }}
      />

      <HouseholdEditorSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        nonprofitId={nonprofitId}
        householdId={sheetHouseholdId}
        households={households}
        members={members}
        softCredits={softCredits}
        rollupInput={rollupInput}
        gifts={giftOptions}
        onChanged={reload}
        onCreated={setSheetHouseholdId}
      />
    </>
  );
}

export default HouseholdDirectory;
