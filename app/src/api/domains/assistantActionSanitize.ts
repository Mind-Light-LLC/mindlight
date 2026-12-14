/**
 * Hardening for assistant action payloads (especially model-originated tool cards).
 */

import type { AssistantActionPayload } from './assistantActionsTypes';
import { isProgramSpecUuid } from '@lib/programSpecV1';

const BYPASS_KEYS = ['executeImmediately', 'skipApproval'] as const;

/** Loose UUID (Supabase-style) - rejects arbitrary strings from model tool args. */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AssistantActionExecuteOptions {
  /**
   * Trusted UI paths only (e.g. explicit “run now” in product code).
   * When false (default), `executeImmediately` / `skipApproval` in payload are ignored.
   */
  allowUnsafePayloadKeys?: boolean;
  /**
   * Payload came from an AI tool suggestion card. Strips bypass flags and tightens ID fields.
   */
  fromAiToolSuggestion?: boolean;
}

export function stripAssistantActionBypassFlags(
  payload: AssistantActionPayload,
): AssistantActionPayload {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {};
  }
  const next: AssistantActionPayload = { ...(payload as AssistantActionPayload) };
  for (const key of BYPASS_KEYS) {
    delete next[key];
  }
  return next;
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/**
 * Remove or narrow fields that should not be attacker-controlled via model tool args.
 */
export function sanitizeToolOriginatedAssistantPayload(
  actionName: string,
  payload: AssistantActionPayload,
): AssistantActionPayload {
  const base = stripAssistantActionBypassFlags(payload);
  delete base.approvalAssigneeProfileId;

  if (actionName === 'event-list-rsvps') {
    const next = { ...base };
    if (!isUuid(next.eventId)) {
      delete next.eventId;
    }
    return next;
  }

  if (actionName === 'grant-draft-proposal') {
    const next = { ...base };
    if (!isUuid(next.grantId)) {
      delete next.grantId;
    }
    return next;
  }

  if (actionName === 'volunteer-opportunity-create') {
    const next = { ...base };
    if (next.status !== 'active' && next.status !== 'draft') {
      delete next.status;
    }
    if (!isUuid(next.eventId)) {
      delete next.eventId;
    }
    return next;
  }

  if (actionName === 'program-create') {
    const next = { ...base };
    if ('campaignId' in next && !isProgramSpecUuid(next.campaignId)) {
      delete next.campaignId;
    }
    if ('campaign_id' in next && !isProgramSpecUuid(next.campaign_id)) {
      delete next.campaign_id;
    }
    const le = next.linkEventIds;
    if (Array.isArray(le)) {
      next.linkEventIds = le.filter((id) => isProgramSpecUuid(id));
    } else delete next.linkEventIds;
    const ler = next.link_event_ids;
    if (Array.isArray(ler)) {
      next.link_event_ids = ler.filter((id) => isProgramSpecUuid(id));
    } else delete next.link_event_ids;
    if ('websiteImport' in next && next.websiteImport && typeof next.websiteImport === 'object') {
      const w = next.websiteImport as Record<string, unknown>;
      const tight: Record<string, unknown> = {};
      if (typeof w.siteUrl === 'string') tight.siteUrl = w.siteUrl.trim().slice(0, 2000);
      if (isUuid(w.orchestrationRunId)) tight.orchestrationRunId = w.orchestrationRunId;
      if (isUuid(w.workItemId)) tight.workItemId = w.workItemId;
      if (typeof w.pipeline === 'string') tight.pipeline = w.pipeline.trim().slice(0, 120);
      if (typeof w.confidence === 'number' && Number.isFinite(w.confidence)) {
        tight.confidence = w.confidence;
      }
      if (typeof w.evidenceSnippet === 'string') {
        tight.evidenceSnippet = w.evidenceSnippet.trim().slice(0, 500);
      }
      if (w.importReview === 'low_confidence') tight.importReview = 'low_confidence';
      next.websiteImport = tight;
    } else delete next.websiteImport;
    return next;
  }

  return base;
}
