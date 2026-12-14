/**
 * Session-persisted live draft store, shared `org_artifacts` synchronization,
 * and boolean flag helpers for the Workspace Side Portal. Persists bounded
 * items (max 20) under `ml_side_portal_live_drafts_v1`. No em dashes.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { OrgArtifactVersionReason } from '@api';
import { hashCitedText } from './sidePortalArtifactDoc';
import { liveDraftToArtifactItem } from './sidePortalModel';
import type { SidePortalArtifactLifecycle, SidePortalLiveDraftPayload } from './sidePortalTypes';
import { useSidePortalOrgArtifacts } from './useSidePortalOrgArtifacts';

export const LIVE_DRAFTS_STORAGE_KEY = 'ml_side_portal_live_drafts_v1';
const MAX_STORED_LIVE_DRAFTS = 20;

interface StoredLiveDraftEntry {
  nonprofitId: string;
  updatedAt: string;
  draft: SidePortalLiveDraftPayload;
}

export function readSidePortalFlag(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    /* ignore storage errors */
  }
  return fallback;
}

export function writeSidePortalFlag(key: string, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, value ? '1' : '0');
  } catch {
    /* ignore storage errors */
  }
}

export function useSidePortalFlagState(
  key: string,
  fallback: boolean,
): [boolean, (next: boolean | ((prev: boolean) => boolean)) => void] {
  const [state, setState] = useState(() => readSidePortalFlag(key, fallback));
  const update = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setState((prev) => {
        const resolved = typeof next === 'function' ? next(prev) : next;
        writeSidePortalFlag(key, resolved);
        return resolved;
      });
    },
    [key],
  );
  return [state, update];
}

function isLiveDraftPayload(val: unknown): val is SidePortalLiveDraftPayload {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const rec = val as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    rec.id.length > 0 &&
    (rec.kind === 'stewardship_note' ||
      rec.kind === 'donor_brief' ||
      rec.kind === 'segment_mailer') &&
    typeof rec.title === 'string' &&
    typeof rec.subject === 'string' &&
    typeof rec.fallbackBody === 'string' &&
    typeof rec.prompt === 'string' &&
    Array.isArray(rec.citations)
  );
}

function readAllStoredEntries(defaultNonprofitId: string): StoredLiveDraftEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(LIVE_DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    const now = new Date().toISOString();
    if (Array.isArray(parsed)) {
      const out: StoredLiveDraftEntry[] = [];
      for (const item of parsed) {
        if (isLiveDraftPayload(item)) {
          out.push({ nonprofitId: defaultNonprofitId, updatedAt: now, draft: item });
        } else if (item && typeof item === 'object' && !Array.isArray(item)) {
          const entry = item as Record<string, unknown>;
          if (isLiveDraftPayload(entry.draft)) {
            out.push({
              nonprofitId:
                typeof entry.nonprofitId === 'string' ? entry.nonprofitId : defaultNonprofitId,
              updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : now,
              draft: entry.draft,
            });
          }
        }
      }
      return out.slice(0, MAX_STORED_LIVE_DRAFTS);
    }
    if (parsed && typeof parsed === 'object') {
      return Object.values(parsed as Record<string, unknown>)
        .filter(isLiveDraftPayload)
        .map((draft) => ({ nonprofitId: defaultNonprofitId, updatedAt: now, draft }))
        .slice(0, MAX_STORED_LIVE_DRAFTS);
    }
  } catch {
    /* ignore malformed session state */
  }
  return [];
}

function writeAllStoredEntries(entries: readonly StoredLiveDraftEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      LIVE_DRAFTS_STORAGE_KEY,
      JSON.stringify(entries.slice(0, MAX_STORED_LIVE_DRAFTS)),
    );
  } catch {
    /* ignore storage quota errors */
  }
}

export function useSidePortalLiveDrafts(nonprofitId: string) {
  const [entries, setEntries] = useState<StoredLiveDraftEntry[]>(() =>
    readAllStoredEntries(nonprofitId),
  );

  useEffect(() => {
    setEntries(readAllStoredEntries(nonprofitId));
  }, [nonprofitId]);

  const patchDraftMetaOnly = useCallback(
    (id: string, patch: Partial<SidePortalLiveDraftPayload>) => {
      setEntries((prev) => {
        let changed = false;
        const next = prev.map((entry) => {
          if (entry.nonprofitId !== nonprofitId || entry.draft.id !== id) return entry;
          changed = true;
          return { ...entry, draft: { ...entry.draft, ...patch } };
        });
        if (changed) writeAllStoredEntries(next);
        return changed ? next : prev;
      });
    },
    [nonprofitId],
  );

  const {
    sharedArtifactItems,
    persistCreatedDraft,
    scheduleDraftSave,
    hydrateSharedArtifact,
    onAdvanceLifecycle,
    onSaveCheckpoint,
  } = useSidePortalOrgArtifacts({ nonprofitId, onPatchDraftMeta: patchDraftMetaOnly });

  const orgEntries = useMemo(
    () => entries.filter((entry) => entry.nonprofitId === nonprofitId),
    [entries, nonprofitId],
  );

  const liveDrafts = useMemo(() => {
    const map: Record<string, SidePortalLiveDraftPayload> = {};
    for (const entry of orgEntries) map[entry.draft.id] = entry.draft;
    return map;
  }, [orgEntries]);

  const liveDraftArtifacts = useMemo(() => {
    const localItems = orgEntries.map((e) => liveDraftToArtifactItem(e.draft, e.updatedAt));
    const knownOrgIds = new Set(
      orgEntries.map((e) => e.draft.orgArtifactId).filter((v): v is string => Boolean(v)),
    );
    const remoteItems = sharedArtifactItems.filter(
      (item) => !item.orgArtifactId || !knownOrgIds.has(item.orgArtifactId),
    );
    return [...localItems, ...remoteItems];
  }, [orgEntries, sharedArtifactItems]);

  const upsertLiveDraft = useCallback(
    (incoming: SidePortalLiveDraftPayload): SidePortalLiveDraftPayload => {
      let resolved: SidePortalLiveDraftPayload = incoming;
      setEntries((prev) => {
        const existing = prev.find(
          (e) => e.nonprofitId === nonprofitId && e.draft.id === incoming.id,
        )?.draft;
        const mergedBody = incoming.initialBody?.trim()
          ? incoming.initialBody
          : existing?.initialBody;
        const mergedCitations = Array.from(
          new Set([...(existing?.citations ?? []), ...incoming.citations]),
        );
        const candidate: SidePortalLiveDraftPayload = existing
          ? {
              ...existing,
              ...incoming,
              citations: mergedCitations,
              ...(mergedBody !== undefined ? { initialBody: mergedBody } : {}),
            }
          : incoming;
        const seedBody = candidate.initialBody?.trim()
          ? candidate.initialBody
          : !candidate.autoStream
            ? candidate.fallbackBody
            : undefined;
        resolved =
          !candidate.sealedBodyHash && seedBody && candidate.citations.length > 0
            ? { ...candidate, sealedBodyHash: hashCitedText(seedBody) }
            : candidate;

        const remaining = prev.filter(
          (e) => !(e.nonprofitId === nonprofitId && e.draft.id === incoming.id),
        );
        const next = [
          { nonprofitId, updatedAt: new Date().toISOString(), draft: resolved },
          ...remaining,
        ].slice(0, MAX_STORED_LIVE_DRAFTS);
        writeAllStoredEntries(next);
        return next;
      });
      persistCreatedDraft(resolved);
      return resolved;
    },
    [nonprofitId, persistCreatedDraft],
  );

  const updateLiveDraft = useCallback(
    (id: string, patch: Partial<SidePortalLiveDraftPayload>) => {
      let updatedDraft: SidePortalLiveDraftPayload | null = null;
      setEntries((prev) => {
        let changed = false;
        const next = prev.map((entry) => {
          if (entry.nonprofitId !== nonprofitId || entry.draft.id !== id) return entry;
          changed = true;
          updatedDraft = { ...entry.draft, ...patch };
          return { ...entry, updatedAt: new Date().toISOString(), draft: updatedDraft };
        });
        if (changed) writeAllStoredEntries(next);
        return changed ? next : prev;
      });
      if (updatedDraft) scheduleDraftSave(updatedDraft);
    },
    [nonprofitId, scheduleDraftSave],
  );

  const hydrateOrgArtifact = useCallback(
    async (orgArtifactId: string): Promise<SidePortalLiveDraftPayload | null> => {
      const hydrated = await hydrateSharedArtifact(orgArtifactId);
      return hydrated ? upsertLiveDraft(hydrated) : null;
    },
    [hydrateSharedArtifact, upsertLiveDraft],
  );

  const advanceDraftLifecycle = useCallback(
    (draftId: string, nextState: SidePortalArtifactLifecycle) =>
      onAdvanceLifecycle(nextState, liveDrafts[draftId] ?? null),
    [liveDrafts, onAdvanceLifecycle],
  );

  const saveDraftCheckpoint = useCallback(
    (draftId: string, reason: OrgArtifactVersionReason = 'checkpoint') =>
      onSaveCheckpoint(reason, liveDrafts[draftId] ?? null),
    [liveDrafts, onSaveCheckpoint],
  );

  return {
    liveDrafts,
    liveDraftArtifacts,
    upsertLiveDraft,
    updateLiveDraft,
    hydrateOrgArtifact,
    advanceDraftLifecycle,
    saveDraftCheckpoint,
  };
}

export function buildSetupLiveDonorDraft(
  segmentRaw: string | undefined,
  customTitle: string,
  citations: string[],
): SidePortalLiveDraftPayload {
  const segmentLabel = segmentRaw ?? 'Major Donors';
  const draftTitle = customTitle.trim() || `${segmentLabel} Stewardship Update`;
  return {
    id: `setup-donor-${segmentLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    kind: 'stewardship_note',
    title: draftTitle,
    audienceLabel: segmentLabel,
    subject: draftTitle,
    fallbackBody: `Thank you for standing with our community as part of our ${segmentLabel.toLowerCase()} circle. Your recorded support keeps active programs running with verified accountability.`,
    prompt: `Draft a warm, concise donor stewardship email for our ${segmentLabel} segment grounded in verified giving records and active program outcomes.`,
    citations,
    autoStream: true,
    domainLabel: 'Donors',
    accentHex: '#db2777',
    artifactKind: 'stewardship-note',
  };
}
