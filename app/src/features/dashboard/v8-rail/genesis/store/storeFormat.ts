import {
  PACK_AUDIENCE_LABEL,
  RECORD_SET_LABEL,
  RECORD_SET_ORDER,
  type PackField,
  type RecordSetKey,
  type WorkspacePack,
} from './packModel';
import type { ListMapping } from './storeMapping';

const UTC_MONTH_DAY = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function fieldSummary(fields: readonly PackField[]): string {
  return fields
    .map((item, index) => (index === 0 ? item.label : item.label.toLowerCase()))
    .join(', ');
}

export interface RestrictedFieldSummary {
  field: PackField;
  label: string;
  extraCount: number;
}

export function firstRestrictedField(fields: readonly PackField[]): RestrictedFieldSummary | null {
  const restricted = fields.filter((item) => item.audience !== 'everyone');
  if (restricted.length === 0) return null;
  const first = restricted[0];
  const extraCount = restricted.length - 1;
  const base = `${first.label}: ${PACK_AUDIENCE_LABEL[first.audience]}`;
  return {
    field: first,
    label: extraCount > 0 ? `${base}, +${extraCount} more` : base,
    extraCount,
  };
}

export function formatReviewed(reviewedOn: string, now: Date = new Date()): string {
  const parsed = new Date(`${reviewedOn}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return `Reviewed ${reviewedOn}`;
  const monthDay = UTC_MONTH_DAY.format(parsed);
  const year = parsed.getUTCFullYear();
  return year === now.getUTCFullYear() ? `Reviewed ${monthDay}` : `Reviewed ${monthDay}, ${year}`;
}

export function formatUsedBy(usedBy: number): string {
  return `Used by ${formatCount(usedBy, 'nonprofit')}`;
}

function joinRecordNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

export function mappingSentence(mapping: readonly ListMapping[], listCount: number): string {
  if (listCount === 0) {
    return 'This workspace reads records you already have and needs no lists of its own.';
  }

  const mappedKeys = new Set<RecordSetKey>();
  let mappedCount = 0;
  for (const entry of mapping) {
    if (entry.target.kind === 'existing') {
      mappedKeys.add(entry.target.recordSet);
      mappedCount += 1;
    }
  }

  if (mappedCount === 0) {
    return `Phil found nothing of yours that fits yet. All ${listCount} ${listCount === 1 ? 'list starts' : 'lists start'} empty, ready for your own spreadsheets.`;
  }

  const orderedLabels = RECORD_SET_ORDER.filter((key) => mappedKeys.has(key)).map(
    (key) => RECORD_SET_LABEL[key],
  );
  const names = joinRecordNames(orderedLabels);

  if (mappedCount >= listCount) {
    if (listCount === 1) {
      return `Phil will map it to what you already have: your ${names} records cover its one list.`;
    }
    return `Phil will map it to what you already have: your ${names} records cover all ${listCount} lists.`;
  }

  return `Phil will map it to what you already have: your ${names} records cover ${mappedCount} of ${listCount} lists.`;
}

function matchesQuery(pack: WorkspacePack, normalized: string): boolean {
  if (normalized.length === 0) return true;
  if (pack.name.toLowerCase().includes(normalized)) return true;
  if (pack.blurb.toLowerCase().includes(normalized)) return true;
  if (pack.origin.kind === 'nonprofit' && pack.origin.orgName.toLowerCase().includes(normalized)) {
    return true;
  }
  return false;
}

export interface FilteredPacks {
  mindLight: readonly WorkspacePack[];
  shared: readonly WorkspacePack[];
  totalCount: number;
}

export function filterPacks(
  mindLight: readonly WorkspacePack[],
  shared: readonly WorkspacePack[],
  query: string,
): FilteredPacks {
  const normalized = query.trim().toLowerCase();
  const filteredMindLight = mindLight.filter((pack) => matchesQuery(pack, normalized));
  const filteredShared = shared.filter((pack) => matchesQuery(pack, normalized));
  return {
    mindLight: filteredMindLight,
    shared: filteredShared,
    totalCount: filteredMindLight.length + filteredShared.length,
  };
}

export function groupPacks(packs: readonly WorkspacePack[]): {
  mindLight: readonly WorkspacePack[];
  shared: readonly WorkspacePack[];
} {
  const mindLight: WorkspacePack[] = [];
  const shared: WorkspacePack[] = [];
  for (const pack of packs) {
    if (pack.origin.kind === 'mind_light') mindLight.push(pack);
    else shared.push(pack);
  }
  return { mindLight, shared };
}
