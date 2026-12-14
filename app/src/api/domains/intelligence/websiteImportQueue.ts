/**
 * Typed client callers for the website scan / import pipeline.
 *
 * Two sub-actions on `nonprofit-api` (`action: 'website-import'`), and only
 * these two are a self-serve client surface:
 *
 *   - `suggest_site`   READ-ONLY. Returns the org's website from the profile, or
 *                      a model-inferred guess with a confidence. Crawls nothing
 *                      and writes nothing.
 *   - `queue_program_drafts`  The GOVERNED scan. Runs
 *                      `runWebsiteImportProgramsOrchestration` on the Edge:
 *                      crawl -> extract -> validate -> one `phil_work_items` row
 *                      per candidate program at `status: 'pending_approval'`.
 *                      It writes NO `nonprofit_programs` row. The human approves
 *                      each draft from the pending-actions inbox, and that
 *                      approval runs the existing `program-create` assistant
 *                      action (draft / approval / audit).
 *
 * Idempotence is server-side and real: each drafted program carries a SHA-256
 * key from `buildWebsiteImportProgramIdempotencyKey`, so re-running the same
 * site does not duplicate work items, and a repeat of the same URL inside the
 * 7-day window comes back with `previouslyImportedAt` set so the caller can say
 * so rather than silently re-queueing.
 *
 * NOT exposed here on purpose: the `execute` sub-action, which stages draft work
 * items for the white-glove admin path. Every surface goes through the
 * work-item gate per `.claude/rules/phil.md`.
 *
 * There is no `website_import` skill in Phil v3 (27 manifests, none of them
 * crawl), so this is a first-class product surface with its own button, not a
 * phrase typed into the chat. The keyword interceptor that used to answer
 * "import programs from our website" was deleted in 36949de05.
 *
 * The request / response shapes mirror the Edge handler by hand. No
 * cross-runtime import (`.claude/rules/supabase.md`). No `any`.
 */

import api from '@api/client';
import type { ApiResponse } from '../../apiClientTypes';

const WEBSITE_IMPORT_FUNCTION = 'nonprofit-api';

/** Where a suggested site came from. `none` means we have nothing to offer. */
export type WebsiteImportSiteSource = 'profile' | 'inferred' | 'none';

/** The read-only site suggestion, already narrowed from the Edge payload. */
export interface WebsiteImportSiteSuggestion {
  suggestedUrl: string | null;
  source: WebsiteImportSiteSource;
  /** 1 for a profile URL, the model's own number for an inferred one, 0 for none. */
  confidence: number;
}

/** What one governed scan actually staged. Every field is reported, never inferred. */
export interface WebsiteImportQueuedDrafts {
  orchestrationRunId: string | null;
  siteUrl: string;
  /** Candidate programs the extraction saw, before validation dropped any. */
  programsSeen: number;
  /** The `phil_work_items` rows now waiting for a human. */
  workItemIds: string[];
  workItemCount: number;
  /** Set when this same URL was already scanned inside the 7-day window. */
  previouslyImportedAt: string | null;
}

/**
 * Both members carry both fields. The repo compiles with `strict: false`, and
 * without `strictNullChecks` TypeScript will not narrow a union on a boolean
 * discriminant, so a two-shape union would force every caller to cast.
 */
export type WebsiteImportQueueResult =
  | { ok: true; queued: WebsiteImportQueuedDrafts; error: null }
  | { ok: false; queued: null; error: string };

// ---------------------------------------------------------------------------
// Pure helpers (no I/O, unit tested directly)
// ---------------------------------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asTrimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

function asCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

/**
 * Accept only a public http(s) URL with a dotted host. This is a UX guard so an
 * obvious typo is caught before a round trip; the real protection is the Edge
 * `fetchGuardedRedirects` SSRF guard, which is what actually keeps a caller from
 * pointing the crawler at an internal address.
 */
export function normalizeWebsiteImportUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  const host = parsed.hostname;
  if (!host.includes('.') || host.startsWith('.') || host.endsWith('.')) return null;
  return parsed.toString();
}

/** Narrow the `suggest_site` payload. An unreadable payload reads as "none". */
export function parseWebsiteImportSuggestion(data: unknown): WebsiteImportSiteSuggestion {
  const root = asRecord(data);
  const url = root ? asTrimmedString(root.suggestedUrl) : null;
  const rawSource = root ? asTrimmedString(root.source) : null;
  const source: WebsiteImportSiteSource =
    rawSource === 'profile' || rawSource === 'inferred' ? rawSource : 'none';
  const confidence =
    root && typeof root.confidence === 'number' && Number.isFinite(root.confidence)
      ? root.confidence
      : 0;
  return {
    suggestedUrl: url,
    source: url ? source : 'none',
    confidence: url ? confidence : 0,
  };
}

/**
 * Narrow the `queue_program_drafts` payload into an honest result.
 *
 * `@api` never throws, so a failed invoke arrives as a populated `error` with
 * `data` null. A payload that carries `ok: false`, or that carries no
 * `orchestrationRunId` at all, is a failure even when the transport succeeded:
 * reporting "queued" off a shape we did not recognise is exactly the fiction
 * this surface must not produce.
 */
export function parseWebsiteImportQueueResponse(
  response: ApiResponse,
  siteUrl: string,
): WebsiteImportQueueResult {
  if (response.error) {
    return { ok: false, queued: null, error: response.error.message || 'Website import failed.' };
  }
  const root = asRecord(response.data);
  if (!root) return { ok: false, queued: null, error: 'Website import returned no result.' };
  if (root.ok === false) {
    return {
      ok: false,
      queued: null,
      error: asTrimmedString(root.error) ?? 'Website import failed.',
    };
  }
  const orchestrationRunId = asTrimmedString(root.orchestrationRunId);
  if (!orchestrationRunId) {
    return {
      ok: false,
      queued: null,
      error: 'Website import did not report a run we can point you at.',
    };
  }
  const workItemIds = Array.isArray(root.workItemIds)
    ? root.workItemIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [];
  const reportedCount = asCount(root.workItemCount);
  const duplicate = asRecord(root.duplicateUrlWarning);
  return {
    ok: true,
    error: null,
    queued: {
      orchestrationRunId,
      siteUrl: asTrimmedString(root.siteUrl) ?? siteUrl,
      programsSeen: asCount(root.programsSeen),
      workItemIds,
      workItemCount: reportedCount || workItemIds.length,
      previouslyImportedAt: duplicate ? asTrimmedString(duplicate.previousRunCreatedAt) : null,
    },
  };
}

// ---------------------------------------------------------------------------
// The api surface
// ---------------------------------------------------------------------------

export function intelligenceApiWebsiteImportMethods() {
  return {
    /** Read-only: what site would we scan? Crawls nothing, writes nothing. */
    suggestWebsiteImportSite: async (
      nonprofitId: string,
    ): Promise<{ suggestion: WebsiteImportSiteSuggestion; error: string | null }> => {
      const { data, error } = await api.invoke(WEBSITE_IMPORT_FUNCTION, {
        action: 'website-import',
        importAction: 'suggest_site',
        nonprofitId,
      });
      if (error) {
        return {
          suggestion: { suggestedUrl: null, source: 'none', confidence: 0 },
          error: error.message || 'Could not check your website.',
        };
      }
      return { suggestion: parseWebsiteImportSuggestion(data), error: null };
    },

    /**
     * The governed scan. Stages one `pending_approval` work item per candidate
     * program and writes no nonprofit row. Idempotent server-side.
     */
    queueWebsiteImportProgramDrafts: async (params: {
      nonprofitId: string;
      siteUrl: string;
    }): Promise<WebsiteImportQueueResult> => {
      const normalized = normalizeWebsiteImportUrl(params.siteUrl);
      if (!normalized) {
        return { ok: false, queued: null, error: 'That does not look like a website address.' };
      }
      const response = await api.invoke(WEBSITE_IMPORT_FUNCTION, {
        action: 'website-import',
        importAction: 'queue_program_drafts',
        nonprofitId: params.nonprofitId,
        siteUrl: normalized,
      });
      return parseWebsiteImportQueueResponse(response, normalized);
    },
  };
}
