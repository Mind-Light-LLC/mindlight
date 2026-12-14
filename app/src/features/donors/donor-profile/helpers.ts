/**
 * Pure, React-free helpers for the donor profile. Unit-testable.
 */

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** Whole days between an ISO date and `now` (null if missing/invalid). */
export function daysSince(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / MS_PER_DAY);
}

/** A short human phrase for how long ago something happened, as of `now`. */
export function relativeTime(iso: string | null | undefined, now: Date = new Date()): string {
  const days = daysSince(iso, now);
  if (days == null) return 'an unknown time ago';
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
  const years = Math.round(days / 365);
  return `${years} year${years === 1 ? '' : 's'} ago`;
}

function formatMoney(n: number): string {
  return `$${Math.round(n || 0).toLocaleString()}`;
}

/*
 * `buildTimeline` used to live here and built a gift-only list for the record's
 * second panel. Both are gone: the record now shows ONE stream, and the merge
 * (gifts + logged interactions + follow-ups) is derived in
 * `donor-activity/donorActivityModel.ts`. That model also fixed what this one
 * got wrong, which is why it was not simply moved: it dated every gift by
 * `created_at`, the row INSERT time, so imported history read as days old.
 */

/**
 * Generate 2-3 plain-English "story so far" sentences from the donor's data.
 * Returns an array of sentence strings so the UI can render them separately.
 * `now` anchors the recency phrase; production leaves it on the real clock.
 */
export function buildStorySoFar(donor: any, now: Date = new Date()): string[] {
  const name = (donor?.firstName || (donor?.name || '').split(' ')[0] || 'This donor').trim();
  const gifts = donor?.giftCount || 0;
  const total = donor?.totalGiven || 0;
  const sentences: string[] = [];

  if (gifts <= 0) {
    sentences.push(`${name} is in your records, but no giving history has been imported yet.`);
    return sentences;
  }

  // Span of the relationship.
  const first = donor?.firstGift;
  const last = donor?.lastGift;
  let span = '';
  if (first && last) {
    const years = Math.max(
      0,
      Math.round((new Date(last).getTime() - new Date(first).getTime()) / (MS_PER_DAY * 365)),
    );
    if (years >= 1) span = ` over ${years} year${years === 1 ? '' : 's'}`;
  }

  const giftWord = gifts === 1 ? 'time' : 'times';
  sentences.push(`${name} has given ${gifts} ${giftWord}${span}, totaling ${formatMoney(total)}.`);

  if (last) {
    sentences.push(`Their most recent gift was ${relativeTime(last, now)}.`);
  }

  const campaigns: string[] = Array.isArray(donor?.campaigns) ? donor.campaigns : [];
  if (campaigns.length > 0) {
    const lead = campaigns.slice(0, 2).join(' and ');
    sentences.push(
      campaigns.length > 2
        ? `They have supported ${lead}, among other campaigns.`
        : `They have supported ${lead}.`,
    );
  }

  return sentences;
}
