/**
 * Households and soft credits, as a mode inside the donor Directory.
 * DonorCRMTable is the only mount point; nothing here adds a route or a tab.
 */
export { default } from './HouseholdDirectory';
export { HouseholdDirectory } from './HouseholdDirectory';
export {
  attributedTotal,
  buildDirectoryEntries,
  indexGifts,
  rollUpHousehold,
  sortEntries,
  toHouseholdDonor,
  CREDIT_REASONS,
  MEMBER_ROLES,
} from './householdModel';
export { householdSummaryLine, householdTotalLabel, householdCreditNotes } from './householdCopy';
