/**
 * Shared `org_artifacts` persistence, hydration, lifecycle review, and version
 * checkpoint hook for Workspace Side Portal live drafts. Calls `orgArtifactsApi`
 * exclusively through `@api`, guards against absent/mocked barrel exports in
 * unit tests, and falls back silently to session storage when offline or gated.
 * No em dashes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as apiBarrel from '@api';
import type { OrgArtifactSummary, OrgArtifactVersionReason } from '@api';
import {
  orgArtifactSummaryToPortalItem,
  parseOrgArtifactToLiveDraft,
  sanitizePortalArtifactKind,
  serializeLiveDraftToOrgDoc,
  type ParsedSidePortalOrgArtifact,
} from './sidePortalArtifactDoc';
import type {
  SidePortalArtifactItem,
  SidePortalArtifactLifecycle,
  SidePortalLiveDraftPayload,
} from './sidePortalTypes';

const PORTAL_ARTIFACT_LIST_LIMIT = 40;
const DEFAULT_SAVE_DEBOUNCE_MS = 320;

export function isRealOrgIdForPortalArtifacts(nonprofitId: string | null | undefined): boolean {
  const trimmed = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  return trimmed.length > 0 && trimmed !== 'unclaimed-user-dashboard';
}

export function resolveOrgArtifactsApi(): typeof apiBarrel.orgArtifactsApi | null {
  try {
    const candidate = apiBarrel.orgArtifactsApi;
    return candidate && typeof candidate.list === 'function' ? candidate : null;
  } catch {
    return null;
  }
}

function normalizeLifecycleState(raw: string | undefined): SidePortalArtifactLifecycle {
  return raw === 'in_review' || raw === 'approved' || raw === 'published' ? raw : 'draft';
}

export interface UseSidePortalOrgArtifactsOptions {
  nonprofitId: string;
  activeDraft?: SidePortalLiveDraftPayload | null;
  onPatchDraftMeta?: (id: string, patch: Partial<SidePortalLiveDraftPayload>) => void;
  debounceMs?: number;
}

export interface UseSidePortalOrgArtifactsResult {
  sharedArtifactItems: SidePortalArtifactItem[];
  lifecycleState: SidePortalArtifactLifecycle;
  version: string;
  versionNumber: number;
  persistCreatedDraft: (draft: SidePortalLiveDraftPayload) => void;
  scheduleDraftSave: (draft: SidePortalLiveDraftPayload) => void;
  hydrateSharedArtifact: (orgArtifactId: string) => Promise<ParsedSidePortalOrgArtifact | null>;
  onAdvanceLifecycle: (
    nextState: SidePortalArtifactLifecycle,
    targetDraft?: SidePortalLiveDraftPayload | null,
  ) => Promise<boolean>;
  onSaveCheckpoint: (
    reason?: OrgArtifactVersionReason,
    targetDraft?: SidePortalLiveDraftPayload | null,
  ) => Promise<number>;
}

export function useSidePortalOrgArtifacts({
  nonprofitId,
  activeDraft = null,
  onPatchDraftMeta,
  debounceMs = DEFAULT_SAVE_DEBOUNCE_MS,
}: UseSidePortalOrgArtifactsOptions): UseSidePortalOrgArtifactsResult {
  const [summaries, setSummaries] = useState<OrgArtifactSummary[]>([]);
  const createdIdByDraftRef = useRef<Record<string, string>>({});
  const inflightCreateRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const latestDraftByIdRef = useRef<Record<string, SidePortalLiveDraftPayload>>({});
  const saveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const patchCallbackRef = useRef(onPatchDraftMeta);
  patchCallbackRef.current = onPatchDraftMeta;

  useEffect(() => {
    let cancelled = false;
    const api = isRealOrgIdForPortalArtifacts(nonprofitId) ? resolveOrgArtifactsApi() : null;
    if (!api) {
      setSummaries([]);
      return undefined;
    }
    void api
      .list(nonprofitId, undefined, PORTAL_ARTIFACT_LIST_LIMIT)
      .then((res) => {
        if (cancelled || res.error || !Array.isArray(res.data)) return;
        setSummaries(
          res.data.filter((r) => r.kind !== 'nonprofit_report' && r.lifecycleState !== 'archived'),
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  useEffect(() => {
    const timers = saveTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const ensureRemoteArtifact = useCallback(
    (draft: SidePortalLiveDraftPayload): Promise<string | null> => {
      latestDraftByIdRef.current[draft.id] = draft;
      const existingId = draft.orgArtifactId ?? createdIdByDraftRef.current[draft.id];
      if (existingId) {
        createdIdByDraftRef.current[draft.id] = existingId;
        return Promise.resolve(existingId);
      }
      const api = isRealOrgIdForPortalArtifacts(nonprofitId) ? resolveOrgArtifactsApi() : null;
      if (!api || typeof api.create !== 'function') return Promise.resolve(null);
      const pending = inflightCreateRef.current.get(draft.id);
      if (pending) return pending;

      const createPromise = api
        .create({
          nonprofitId,
          kind: sanitizePortalArtifactKind(draft.artifactKind, draft.kind),
          title: draft.title,
          doc: serializeLiveDraftToOrgDoc(draft),
        })
        .then((res) => {
          inflightCreateRef.current.delete(draft.id);
          if (res.error || !res.data) return null;
          createdIdByDraftRef.current[draft.id] = res.data.id;
          patchCallbackRef.current?.(draft.id, {
            orgArtifactId: res.data.id,
            version: res.data.version,
            lifecycleState: normalizeLifecycleState(res.data.lifecycleState),
          });
          return res.data.id;
        })
        .catch(() => {
          inflightCreateRef.current.delete(draft.id);
          return null;
        });

      inflightCreateRef.current.set(draft.id, createPromise);
      return createPromise;
    },
    [nonprofitId],
  );

  const flushDraftSave = useCallback(
    async (draftId: string): Promise<void> => {
      const latest = latestDraftByIdRef.current[draftId];
      const api = isRealOrgIdForPortalArtifacts(nonprofitId) ? resolveOrgArtifactsApi() : null;
      if (!latest || !api || typeof api.saveDoc !== 'function') return;
      const remoteId = await ensureRemoteArtifact(latest);
      if (!remoteId) return;
      const freshest = latestDraftByIdRef.current[draftId] ?? latest;
      try {
        await api.saveDoc(remoteId, serializeLiveDraftToOrgDoc(freshest));
        if (typeof api.setTitle === 'function') await api.setTitle(remoteId, freshest.title);
      } catch {
        /* silent session fallback */
      }
    },
    [ensureRemoteArtifact, nonprofitId],
  );

  const persistCreatedDraft = useCallback(
    (draft: SidePortalLiveDraftPayload) => {
      latestDraftByIdRef.current[draft.id] = draft;
      if (draft.orgArtifactId || createdIdByDraftRef.current[draft.id])
        void flushDraftSave(draft.id);
      else void ensureRemoteArtifact(draft);
    },
    [ensureRemoteArtifact, flushDraftSave],
  );

  const scheduleDraftSave = useCallback(
    (draft: SidePortalLiveDraftPayload) => {
      latestDraftByIdRef.current[draft.id] = draft;
      const prevTimer = saveTimersRef.current.get(draft.id);
      if (prevTimer) clearTimeout(prevTimer);
      saveTimersRef.current.set(
        draft.id,
        setTimeout(() => {
          saveTimersRef.current.delete(draft.id);
          void flushDraftSave(draft.id);
        }, debounceMs),
      );
    },
    [debounceMs, flushDraftSave],
  );

  const hydrateSharedArtifact = useCallback(
    async (orgArtifactId: string): Promise<ParsedSidePortalOrgArtifact | null> => {
      const api = isRealOrgIdForPortalArtifacts(nonprofitId) ? resolveOrgArtifactsApi() : null;
      if (!api || typeof api.get !== 'function') return null;
      try {
        const res = await api.get(orgArtifactId);
        if (res.error || !res.data || res.data.kind === 'nonprofit_report') return null;
        const parsed = parseOrgArtifactToLiveDraft(res.data);
        createdIdByDraftRef.current[parsed.id] = parsed.orgArtifactId;
        latestDraftByIdRef.current[parsed.id] = parsed;
        return parsed;
      } catch {
        return null;
      }
    },
    [nonprofitId],
  );

  const onAdvanceLifecycle = useCallback(
    async (
      nextState: SidePortalArtifactLifecycle,
      targetDraft?: SidePortalLiveDraftPayload | null,
    ): Promise<boolean> => {
      const draft = targetDraft ?? activeDraft;
      if (!draft) return false;
      patchCallbackRef.current?.(draft.id, { lifecycleState: nextState });
      const remoteId = await ensureRemoteArtifact(draft);
      if (remoteId) {
        setSummaries((prev) =>
          prev.map((row) => (row.id === remoteId ? { ...row, lifecycleState: nextState } : row)),
        );
      }
      const api = resolveOrgArtifactsApi();
      if (!remoteId || !api || typeof api.setLifecycle !== 'function') return true;
      try {
        return (await api.setLifecycle(remoteId, nextState)).ok;
      } catch {
        return false;
      }
    },
    [activeDraft, ensureRemoteArtifact],
  );

  const onSaveCheckpoint = useCallback(
    async (
      reason: OrgArtifactVersionReason = 'checkpoint',
      targetDraft?: SidePortalLiveDraftPayload | null,
    ): Promise<number> => {
      const draft = targetDraft ?? activeDraft;
      const currVersion = draft?.version && draft.version >= 1 ? draft.version : 1;
      if (!draft) return currVersion;
      const pendingTimer = saveTimersRef.current.get(draft.id);
      if (pendingTimer) {
        clearTimeout(pendingTimer);
        saveTimersRef.current.delete(draft.id);
        await flushDraftSave(draft.id);
      }
      let nextVersion = currVersion + 1;
      const remoteId = await ensureRemoteArtifact(draft);
      const api = resolveOrgArtifactsApi();
      if (remoteId && api && typeof api.snapshot === 'function') {
        try {
          const res = await api.snapshot(remoteId, reason);
          if (!res.error && typeof res.version === 'number') {
            nextVersion = res.version > currVersion ? res.version : currVersion + 1;
          }
        } catch {
          /* keep local bumped version */
        }
      }
      patchCallbackRef.current?.(draft.id, { version: nextVersion });
      if (remoteId) {
        setSummaries((prev) =>
          prev.map((row) => (row.id === remoteId ? { ...row, version: nextVersion } : row)),
        );
      }
      return nextVersion;
    },
    [activeDraft, ensureRemoteArtifact, flushDraftSave],
  );

  const sharedArtifactItems = useMemo(
    () => summaries.map((row) => orgArtifactSummaryToPortalItem(row)),
    [summaries],
  );
  const versionNumber = activeDraft?.version && activeDraft.version >= 1 ? activeDraft.version : 1;

  return {
    sharedArtifactItems,
    lifecycleState: activeDraft?.lifecycleState ?? 'draft',
    version: `v${versionNumber}`,
    versionNumber,
    persistCreatedDraft,
    scheduleDraftSave,
    hydrateSharedArtifact,
    onAdvanceLifecycle,
    onSaveCheckpoint,
  };
}
