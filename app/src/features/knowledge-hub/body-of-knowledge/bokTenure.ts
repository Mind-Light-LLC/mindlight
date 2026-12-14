/**
 * Tenure copy for Body of Knowledge people. Shared by the fact projection
 * (exports) and the entity roster (the clickable page). Never a raw date.
 *
 * Pure: callers pass `now` so tests do not depend on the wall clock.
 */
export function tenureMonths(joinedAt: string | null | undefined, now: Date): number | null {
  if (!joinedAt) return null;
  const started = new Date(joinedAt);
  if (Number.isNaN(started.getTime()) || started > now) return null;
  return (now.getFullYear() - started.getFullYear()) * 12 + (now.getMonth() - started.getMonth());
}

/** "3 years", "7 months", "new this month". */
export function tenureLabel(months: number): string {
  if (months < 1) return 'new this month';
  if (months < 12) return `${months} month${months === 1 ? '' : 's'}`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const y = `${years} year${years === 1 ? '' : 's'}`;
  return rest === 0 ? y : `${y} ${rest} month${rest === 1 ? '' : 's'}`;
}
