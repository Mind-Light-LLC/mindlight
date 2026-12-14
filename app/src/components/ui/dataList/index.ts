/**
 * The one list (contract rule C7): search, sort, paginate through one model,
 * one header, one pager. Rows stay the caller's: `ListRow` or `GlassListRow`
 * for entity rows, a table element when columns must line up.
 *
 * The barrel exports what a consumer uses TODAY. Donors and Team took the
 * header and pager on 2026-09-02; the five tables of D1.4a (Team volunteers,
 * Finance donations, Programs beneficiaries, Volunteers opportunities,
 * Verification attestations) own their rows through `useDataList`, so it is
 * exported here from that cell on. D1.4b moved the Donors directory's sort and
 * page state out of `useDonorList` and into a parent-owned `useDataList`, so
 * the directory and its household mode share one `DataListState`, and both
 * types are exported for that. D1.4c handed the Donor Brief picker's page to
 * `DonorSelector` as a prop, so the pager's props type is exported for that
 * one consumer. The model functions stay in their own module
 * with their own tests. The dead-code ratchet counts an unused barrel export as
 * debt, and an export nobody imports is exactly that.
 */
export { type DataListColumn, type SortState } from './dataListModel';
export { DataListHeader } from './DataListHeader';
export { DataListPager, type DataListPagerProps } from './DataListPager';
export { useDataList, type DataListState } from './useDataList';
