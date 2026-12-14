/**
 * The awarded amount of one grant row, read from columns that exist.
 *
 * `nonprofit_grants` has no `amount_awarded` column. Verified against the live
 * schema on 2026-09-23, and the generated `Database` type agrees. The column
 * lives on `nonprofit_grant_applications`, and the award trigger
 * (`on_grant_status_change`) fires on that table, not on grants. The one writer
 * that turns an awarded application into a grant record, Phil's
 * `record_awarded_grant`, stores the awarded amount in
 * `nonprofit_grants.amount_requested` with `status = 'awarded'`, because there
 * is nowhere else on the row to put it.
 *
 * Until this helper existed both client readers (`calculateGrantStats` and
 * `useOrgSnapshot`) summed `g.amount_awarded` off grant rows, so "total awarded"
 * read 0 for every organization, including the ones with awarded grants.
 *
 * The rule, in order:
 *   1. An explicit numeric `amount_awarded` wins. Application rows carry one,
 *      and any future column on grants would too.
 *   2. Otherwise a grant in `awarded` status is worth its `amount_requested`.
 *   3. A grant in any other status has no awarded amount.
 *
 * Domain fact, not a model fact: nothing here depends on which model wrote the
 * row.
 */
export interface AwardedAmountSource {
  amount_awarded?: number | string | null;
  amount_requested?: number | string | null;
  status?: string | null;
}

const AWARDED_STATUS = 'awarded';

/** A finite number from a numeric or numeric-string cell; null for anything else. */
const toAmount = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

export function awardedAmountOf(grant: AwardedAmountSource | null | undefined): number {
  if (!grant) return 0;
  const explicit = toAmount(grant.amount_awarded);
  if (explicit !== null) return explicit;
  if (grant.status !== AWARDED_STATUS) return 0;
  return toAmount(grant.amount_requested) ?? 0;
}
