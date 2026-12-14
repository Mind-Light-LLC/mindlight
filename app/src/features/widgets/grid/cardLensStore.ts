/**
 * Mutable card lens descriptor store: lets individuals and org leads tune a card's title,
 * summary sentence, time window, focus filter, visual mark, and standing Phil authority
 * without mutating Mind Light's baseline module code.
 */
import { useCallback, useEffect, useState } from 'react';
import type { CardPage } from './gridTypes';

export type CardPhilAuthority = 'suggest' | 'approve' | 'auto';
export type CardTimeWindow = 'all_active' | 'next_30_days' | 'next_90_days' | 'fiscal_year';
export type CardMarkChoice = 'default' | 'table' | 'bars' | 'rings' | 'meters';

export interface CardLensOverride {
  title?: string;
  sentence?: string;
  window?: CardTimeWindow;
  filterQuery?: string;
  thresholdAmount?: number | null;
  markOverride?: CardMarkChoice;
  philAuthority?: CardPhilAuthority;
  scope?: 'personal' | 'org';
  updatedBy?: 'user' | 'phil';
  updatedAt: string;
}

export interface WriteCardLensInput {
  readonly page: CardPage;
  readonly cardKey: string;
  readonly orgKey?: string | null;
  readonly patch: Omit<Partial<CardLensOverride>, 'updatedAt'>;
  readonly scope?: 'personal' | 'org';
  readonly updatedBy?: 'user' | 'phil';
}

export interface WriteCardLensFn {
  (input: WriteCardLensInput): CardLensOverride;
  (
    page: CardPage,
    cardKey: string,
    patch: Omit<Partial<CardLensOverride>, 'updatedAt'>,
    orgKey?: string | null,
  ): CardLensOverride;
}

export const CARD_LENS_PERSONAL_STORAGE_KEY = 'ml_card_lens_personal_v1';
export const CARD_LENS_ORG_STORAGE_KEY = 'ml_card_lens_org_v1';
export const CARD_LENS_UPDATED_EVENT = 'ml-card-lens-updated';

const AUTHORITIES = new Set(['suggest', 'approve', 'auto']);
const WINDOWS = new Set(['all_active', 'next_30_days', 'next_90_days', 'fiscal_year']);
const MARKS = new Set(['default', 'table', 'bars', 'rings', 'meters']);
let lastMs = 0;

const normOrg = (orgKey?: string | null) => orgKey?.trim() || 'default';
const mapKey = (page: CardPage, cardKey: string, orgKey?: string | null) =>
  `${normOrg(orgKey)}:${page}:${cardKey}`;

function sanitize(raw: unknown): CardLensOverride | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.updatedAt !== 'string' || !r.updatedAt) return null;
  const out: CardLensOverride = { updatedAt: r.updatedAt };
  if (typeof r.title === 'string') out.title = r.title;
  if (typeof r.sentence === 'string') out.sentence = r.sentence;
  if (typeof r.filterQuery === 'string') out.filterQuery = r.filterQuery;
  if (r.thresholdAmount === null) out.thresholdAmount = null;
  else if (typeof r.thresholdAmount === 'number' && Number.isFinite(r.thresholdAmount))
    out.thresholdAmount = r.thresholdAmount;
  if (typeof r.window === 'string' && WINDOWS.has(r.window))
    out.window = r.window as CardTimeWindow;
  if (typeof r.markOverride === 'string' && MARKS.has(r.markOverride))
    out.markOverride = r.markOverride as CardMarkChoice;
  if (typeof r.philAuthority === 'string' && AUTHORITIES.has(r.philAuthority))
    out.philAuthority = r.philAuthority as CardPhilAuthority;
  if (r.scope === 'personal' || r.scope === 'org') out.scope = r.scope;
  if (r.updatedBy === 'user' || r.updatedBy === 'phil') out.updatedBy = r.updatedBy;
  return out;
}

function readMap(storageKey: string): Record<string, CardLensOverride> {
  if (typeof window === 'undefined') return {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, CardLensOverride> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      const clean = sanitize(v);
      if (clean) out[k] = clean;
    }
    return out;
  } catch {
    return {};
  }
}

function writeMap(storageKey: string, map: Record<string, CardLensOverride>): void {
  if (typeof window === 'undefined') return;
  try {
    if (!Object.keys(map).length) window.localStorage.removeItem(storageKey);
    else window.localStorage.setItem(storageKey, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

const emitUpdate = (orgKey: string, page: CardPage, cardKey: string, scope: string) => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CARD_LENS_UPDATED_EVENT, { detail: { orgKey, page, cardKey, scope } }),
    );
  }
};

export function readCardLensOverride(
  page: CardPage,
  cardKey: string,
  orgKey?: string | null,
): CardLensOverride | null {
  const k = mapKey(page, cardKey, orgKey);
  const org = readMap(CARD_LENS_ORG_STORAGE_KEY)[k] ?? null;
  const personal = readMap(CARD_LENS_PERSONAL_STORAGE_KEY)[k] ?? null;
  if (!org || !personal) return personal ?? org;
  return Date.parse(org.updatedAt) > Date.parse(personal.updatedAt)
    ? { ...personal, ...org }
    : { ...org, ...personal };
}

export const writeCardLensOverride: WriteCardLensFn = (
  first: WriteCardLensInput | CardPage,
  cardKeyArg?: string,
  patchArg?: Omit<Partial<CardLensOverride>, 'updatedAt'>,
  orgKeyArg?: string | null,
): CardLensOverride => {
  const inp: WriteCardLensInput =
    typeof first === 'string'
      ? { page: first, cardKey: cardKeyArg ?? '', patch: patchArg ?? {}, orgKey: orgKeyArg }
      : first;
  const scope = inp.scope ?? inp.patch.scope ?? 'personal';
  const updatedBy = inp.updatedBy ?? inp.patch.updatedBy ?? 'user';
  const storageKey = scope === 'org' ? CARD_LENS_ORG_STORAGE_KEY : CARD_LENS_PERSONAL_STORAGE_KEY;
  const k = mapKey(inp.page, inp.cardKey, inp.orgKey);
  const bucket = readMap(storageKey);
  lastMs = Math.max(Date.now(), lastMs + 1);
  const next: CardLensOverride = {
    ...bucket[k],
    ...inp.patch,
    scope,
    updatedBy,
    updatedAt: new Date(lastMs).toISOString(),
  };
  bucket[k] = next;
  writeMap(storageKey, bucket);
  emitUpdate(normOrg(inp.orgKey), inp.page, inp.cardKey, scope);
  return next;
};

export function clearCardLensOverride(
  page: CardPage,
  cardKey: string,
  orgKey?: string | null,
  scope: 'personal' | 'org' | 'all' = 'all',
): void {
  const k = mapKey(page, cardKey, orgKey);
  for (const [target, key] of [
    ['personal', CARD_LENS_PERSONAL_STORAGE_KEY],
    ['org', CARD_LENS_ORG_STORAGE_KEY],
  ] as const) {
    if (scope === target || scope === 'all') {
      const m = readMap(key);
      if (k in m) {
        delete m[k];
        writeMap(key, m);
      }
    }
  }
  emitUpdate(normOrg(orgKey), page, cardKey, scope);
}

export function isCardLensCustomized(o: CardLensOverride | null): boolean {
  return Boolean(
    o &&
    (o.title?.trim() ||
      o.sentence?.trim() ||
      o.filterQuery?.trim() ||
      o.thresholdAmount != null ||
      (o.window && o.window !== 'all_active') ||
      (o.markOverride && o.markOverride !== 'default') ||
      (o.philAuthority && o.philAuthority !== 'suggest')),
  );
}

export function useCardLensConfig(page: CardPage, cardKey: string, orgKey?: string | null) {
  const org = normOrg(orgKey);
  const [override, setOverride] = useState<CardLensOverride | null>(() =>
    readCardLensOverride(page, cardKey, org),
  );

  useEffect(() => {
    setOverride(readCardLensOverride(page, cardKey, org));
    const sync = (e: Event) => {
      const d =
        e instanceof CustomEvent && e.detail
          ? (e.detail as { orgKey?: string; page?: string; cardKey?: string })
          : null;
      if (
        d &&
        ((d.page && d.page !== page) ||
          (d.cardKey && d.cardKey !== cardKey) ||
          (d.orgKey && d.orgKey !== org))
      )
        return;
      setOverride(readCardLensOverride(page, cardKey, org));
    };
    window.addEventListener(CARD_LENS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(CARD_LENS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [page, cardKey, org]);

  const savePersonal = useCallback(
    (patch: Omit<Partial<CardLensOverride>, 'updatedAt'>) =>
      writeCardLensOverride({
        page,
        cardKey,
        orgKey: org,
        patch,
        scope: 'personal',
        updatedBy: patch.updatedBy ?? 'user',
      }),
    [page, cardKey, org],
  );
  const saveOrg = useCallback(
    (patch: Omit<Partial<CardLensOverride>, 'updatedAt'>) =>
      writeCardLensOverride({
        page,
        cardKey,
        orgKey: org,
        patch,
        scope: 'org',
        updatedBy: patch.updatedBy ?? 'user',
      }),
    [page, cardKey, org],
  );
  const reset = useCallback(
    () => clearCardLensOverride(page, cardKey, org, 'all'),
    [page, cardKey, org],
  );

  return {
    override,
    isCustomized: isCardLensCustomized(override),
    philAuthority: override?.philAuthority ?? 'suggest',
    savePersonal,
    saveOrg,
    reset,
  };
}
