export type BaseWorkspaceId = 'financials' | 'donors' | 'programs' | 'grants';
export type RailGroupTarget = 'primary' | 'more';

export interface RailCustomWorkspace {
  id: string;
  label: string;
  baseWorkspace: BaseWorkspaceId;
  pageId?: string | null;
  group: RailGroupTarget;
  iconId?: string | null;
  colorId?: string | null;
}

export interface RailToolkitConfig {
  primaryOrder: string[];
  moreOrder: string[];
  customWorkspaces: RailCustomWorkspace[];
}

export interface RailPillLike {
  id: string;
  label: string;
  railGroup?: string;
  railOrder?: number;
}

const STORAGE_PREFIX = 'ml_rail_toolkit_v1:';
const BASE_WORKSPACES: ReadonlySet<string> = new Set([
  'financials',
  'donors',
  'programs',
  'grants',
]);

export const emptyRailToolkitConfig = (): RailToolkitConfig => ({
  primaryOrder: [],
  moreOrder: [],
  customWorkspaces: [],
});

export const isCustomizedRailToolkit = (c: RailToolkitConfig | null | undefined): boolean =>
  Boolean(c && (c.primaryOrder.length || c.moreOrder.length || c.customWorkspaces.length));

const cleanStr = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

function dedupeStrings(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const id = cleanStr(raw);
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function parseCustomWorkspace(raw: unknown): RailCustomWorkspace | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const id = cleanStr(r.id);
  const label = cleanStr(r.label);
  const baseWorkspace = cleanStr(r.baseWorkspace);
  if (!id.startsWith('custom:') || !label || !BASE_WORKSPACES.has(baseWorkspace)) return null;
  const parsed: RailCustomWorkspace = {
    id,
    label,
    baseWorkspace: baseWorkspace as BaseWorkspaceId,
    pageId: cleanStr(r.pageId) || null,
    group: r.group === 'more' ? 'more' : 'primary',
  };
  const iconId = cleanStr(r.iconId);
  const colorId = cleanStr(r.colorId);
  if (iconId) parsed.iconId = iconId;
  if (colorId) parsed.colorId = colorId;
  return parsed;
}

export function parseRailToolkitConfig(raw: unknown): RailToolkitConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyRailToolkitConfig();
  const r = raw as Record<string, unknown>;
  return {
    primaryOrder: Array.isArray(r.primaryOrder) ? dedupeStrings(r.primaryOrder as string[]) : [],
    moreOrder: Array.isArray(r.moreOrder)
      ? dedupeStrings(r.moreOrder as string[]).filter((id) => id !== 'home')
      : [],
    customWorkspaces: Array.isArray(r.customWorkspaces)
      ? r.customWorkspaces
          .map(parseCustomWorkspace)
          .filter((x): x is RailCustomWorkspace => x !== null)
      : [],
  };
}

export function loadRailToolkitConfig(orgKey: string | null | undefined): RailToolkitConfig {
  const key = cleanStr(orgKey) || 'default';
  if (typeof window === 'undefined' || !window.localStorage) return emptyRailToolkitConfig();
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return raw ? parseRailToolkitConfig(JSON.parse(raw)) : emptyRailToolkitConfig();
  } catch {
    return emptyRailToolkitConfig();
  }
}

export function saveRailToolkitConfig(
  orgKey: string | null | undefined,
  config: RailToolkitConfig,
): void {
  const key = cleanStr(orgKey) || 'default';
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (!isCustomizedRailToolkit(config)) window.localStorage.removeItem(`${STORAGE_PREFIX}${key}`);
    else window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, JSON.stringify(config));
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

export function applyRailToolkitOrder<T extends RailPillLike>(
  defaultPrimary: readonly T[],
  defaultMore: readonly T[],
  customPills: readonly T[],
  config: RailToolkitConfig | null | undefined,
): { primary: T[]; more: T[] } {
  if (!config || !isCustomizedRailToolkit(config)) {
    return { primary: [...defaultPrimary], more: [...defaultMore] };
  }
  const allById = new Map<string, T>(
    [...defaultPrimary, ...defaultMore, ...customPills].map((p) => [p.id, p]),
  );
  const customGroups = new Map(config.customWorkspaces.map((cw) => [cw.id, cw.group]));
  const explicitPrimary = new Set(config.primaryOrder);
  const explicitMore = new Set(config.moreOrder.filter((id) => id !== 'home'));
  const primaryIds: string[] = [];
  const moreIds: string[] = [];
  const placed = new Set<string>();
  const place = (id: string, group: RailGroupTarget) => {
    if (!placed.has(id) && allById.has(id)) {
      (group === 'primary' ? primaryIds : moreIds).push(id);
      placed.add(id);
    }
  };
  if (allById.has('home')) place('home', 'primary');
  for (const id of config.primaryOrder) if (!explicitMore.has(id)) place(id, 'primary');
  for (const id of config.moreOrder) place(id, 'more');
  for (const p of defaultPrimary) place(p.id, explicitMore.has(p.id) ? 'more' : 'primary');
  for (const p of customPills) place(p.id, customGroups.get(p.id) ?? 'primary');
  for (const p of defaultMore) place(p.id, explicitPrimary.has(p.id) ? 'primary' : 'more');
  return {
    primary: primaryIds.map((id) => allById.get(id)!).filter(Boolean),
    more: moreIds.map((id) => allById.get(id)!).filter(Boolean),
  };
}

const withCustomGroup = (cws: readonly RailCustomWorkspace[], id: string, group: RailGroupTarget) =>
  cws.map((cw) => (cw.id === id ? { ...cw, group } : cw));

export function movePillBetweenGroups(
  config: RailToolkitConfig,
  currentPrimaryIds: readonly string[],
  currentMoreIds: readonly string[],
  pillId: string,
  targetGroup: RailGroupTarget,
): RailToolkitConfig {
  if (pillId === 'home') return config;
  const primary = currentPrimaryIds.filter((id) => id !== pillId);
  const more = currentMoreIds.filter((id) => id !== pillId);
  (targetGroup === 'primary' ? primary : more).push(pillId);
  return {
    ...config,
    primaryOrder: dedupeStrings(
      primary.includes('home') ? ['home', ...primary.filter((id) => id !== 'home')] : primary,
    ),
    moreOrder: dedupeStrings(more),
    customWorkspaces: withCustomGroup(config.customWorkspaces, pillId, targetGroup),
  };
}

export function reorderPillInToolkit(
  config: RailToolkitConfig,
  currentPrimaryIds: readonly string[],
  currentMoreIds: readonly string[],
  pillId: string,
  direction: 'up' | 'down',
): RailToolkitConfig {
  if (pillId === 'home') return config;
  const swap = (list: readonly string[], minIdx: number): string[] => {
    const next = [...list];
    const idx = next.indexOf(pillId);
    const to = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || to < minIdx || to >= next.length) return next;
    const [item] = next.splice(idx, 1);
    next.splice(to, 0, item);
    return next;
  };
  if (currentPrimaryIds.includes(pillId)) {
    return {
      ...config,
      primaryOrder: dedupeStrings(swap(currentPrimaryIds, currentPrimaryIds[0] === 'home' ? 1 : 0)),
      moreOrder: dedupeStrings(currentMoreIds),
    };
  }
  if (currentMoreIds.includes(pillId)) {
    return {
      ...config,
      primaryOrder: dedupeStrings(currentPrimaryIds),
      moreOrder: dedupeStrings(swap(currentMoreIds, 0)),
    };
  }
  return config;
}

export function dropPillOnTargetInToolkit(
  config: RailToolkitConfig,
  currentPrimaryIds: readonly string[],
  currentMoreIds: readonly string[],
  draggedId: string,
  targetId: string,
): RailToolkitConfig {
  if (!draggedId || !targetId || draggedId === 'home' || draggedId === targetId) return config;
  if (targetId === 'more') {
    return movePillBetweenGroups(config, currentPrimaryIds, currentMoreIds, draggedId, 'more');
  }
  const primaryWithout = currentPrimaryIds.filter((id) => id !== draggedId);
  const moreWithout = currentMoreIds.filter((id) => id !== draggedId);
  const spliceOnto = (source: readonly string[], without: readonly string[], minIdx: number) => {
    const next = [...without];
    const fromIdx = source.indexOf(draggedId);
    const toIdx = source.indexOf(targetId);
    const idxInWithout = next.indexOf(targetId);
    const insertIdx =
      targetId === 'home'
        ? minIdx
        : fromIdx !== -1 && fromIdx < toIdx
          ? idxInWithout + 1
          : Math.max(minIdx, idxInWithout);
    next.splice(insertIdx, 0, draggedId);
    return next;
  };
  if (currentPrimaryIds.includes(targetId)) {
    const minIdx = primaryWithout[0] === 'home' ? 1 : 0;
    return {
      ...config,
      primaryOrder: dedupeStrings(spliceOnto(currentPrimaryIds, primaryWithout, minIdx)),
      moreOrder: dedupeStrings(moreWithout),
      customWorkspaces: withCustomGroup(config.customWorkspaces, draggedId, 'primary'),
    };
  }
  if (currentMoreIds.includes(targetId)) {
    return {
      ...config,
      primaryOrder: dedupeStrings(primaryWithout),
      moreOrder: dedupeStrings(spliceOnto(currentMoreIds, moreWithout, 0)),
      customWorkspaces: withCustomGroup(config.customWorkspaces, draggedId, 'more'),
    };
  }
  return config;
}

export function addCustomWorkspaceToToolkit(
  config: RailToolkitConfig,
  currentPrimaryIds: readonly string[],
  currentMoreIds: readonly string[],
  input: {
    label: string;
    baseWorkspace: BaseWorkspaceId;
    group: RailGroupTarget;
    pageId?: string | null;
    iconId?: string | null;
    colorId?: string | null;
  },
): { config: RailToolkitConfig; created: RailCustomWorkspace | null } {
  const trimmed = input.label.trim();
  const slug = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  if (!trimmed || !slug || !BASE_WORKSPACES.has(input.baseWorkspace)) {
    return { config, created: null };
  }
  const baseId = `custom:${input.baseWorkspace}:${slug}`;
  const existing = new Set([
    ...currentPrimaryIds,
    ...currentMoreIds,
    ...config.customWorkspaces.map((cw) => cw.id),
  ]);
  let id = baseId;
  for (let suffix = 2; existing.has(id); suffix += 1) id = `${baseId}-${suffix}`;
  const created: RailCustomWorkspace = {
    id,
    label: trimmed,
    baseWorkspace: input.baseWorkspace,
    pageId: input.pageId ?? null,
    group: input.group,
  };
  if (cleanStr(input.iconId)) created.iconId = cleanStr(input.iconId);
  if (cleanStr(input.colorId)) created.colorId = cleanStr(input.colorId);
  return {
    config: {
      primaryOrder: dedupeStrings(
        input.group === 'primary' ? [...currentPrimaryIds, id] : currentPrimaryIds,
      ),
      moreOrder: dedupeStrings(input.group === 'more' ? [...currentMoreIds, id] : currentMoreIds),
      customWorkspaces: [...config.customWorkspaces, created],
    },
    created,
  };
}

export function updateCustomWorkspaceInToolkit(
  config: RailToolkitConfig,
  customId: string,
  patch: {
    label?: string;
    iconId?: string | null;
    colorId?: string | null;
    pageId?: string | null;
  },
): RailToolkitConfig {
  let changed = false;
  const customWorkspaces = config.customWorkspaces.map((cw) => {
    if (cw.id !== customId) return cw;
    changed = true;
    const next: RailCustomWorkspace = { ...cw };
    if (cleanStr(patch.label)) next.label = cleanStr(patch.label);
    if ('pageId' in patch) next.pageId = cleanStr(patch.pageId) || null;
    if ('iconId' in patch) {
      const iconId = cleanStr(patch.iconId);
      if (iconId) next.iconId = iconId;
      else delete next.iconId;
    }
    if ('colorId' in patch) {
      const colorId = cleanStr(patch.colorId);
      if (colorId) next.colorId = colorId;
      else delete next.colorId;
    }
    return next;
  });
  return changed ? { ...config, customWorkspaces } : config;
}

export function removeCustomWorkspaceFromToolkit(
  config: RailToolkitConfig,
  currentPrimaryIds: readonly string[],
  currentMoreIds: readonly string[],
  customId: string,
): RailToolkitConfig {
  return {
    primaryOrder: dedupeStrings(currentPrimaryIds.filter((id) => id !== customId)),
    moreOrder: dedupeStrings(currentMoreIds.filter((id) => id !== customId)),
    customWorkspaces: config.customWorkspaces.filter((cw) => cw.id !== customId),
  };
}

export function resolveRailPillTargetTab(
  pillId: string,
  customWorkspaces: readonly RailCustomWorkspace[],
): string {
  return customWorkspaces.find((cw) => cw.id === pillId)?.baseWorkspace ?? pillId;
}
