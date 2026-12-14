/**
 * Governed `fund_upsert` handler (`MN-01`, `MN-06`).
 *
 * Matches case-insensitively by `fund_id` or `(nonprofit_id, name)` on
 * `public.nonprofit_funds`, enforces ASC 958 / ASU 2016-14 DB CHECK coherence
 * (`20260805170204_finance_spine_noncash_netassets.sql`), and records document
 * provenance in `public.org_assertions` when supplied.
 *
 * Runs client-side only after human approval; fail-closed via `@api`.
 * No `any`, no dashes in prose.
 */

import api from '@api/client';
import { financialsFundsApi } from '../../financialsFunds';
import { orgAssertionsApi } from '../../orgAssertions';
import type { AssistantActionResult } from '../../assistantActionsTypes';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const RESTRICTION_TYPES = new Set(['time', 'purpose', 'time_and_purpose', 'perpetual']);
const FUND_STATUSES = new Set(['active', 'closed']);

type NetAssetClass = 'without_donor_restrictions' | 'with_donor_restrictions';
type RestrictionType = 'time' | 'purpose' | 'time_and_purpose' | 'perpetual';

function fail(message: string): AssistantActionResult {
  return { success: false, data: null, message };
}

function cleanString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function errorReason(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return fallback;
}

function fmtDollars(value: number): string {
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function slugFieldKey(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return `fund_${slug || 'named'}`;
}

function extractSavedRow(data: unknown): Record<string, unknown> | null {
  const row = Array.isArray(data) ? data[0] : data;
  return row && typeof row === 'object' ? (row as Record<string, unknown>) : null;
}

export async function handleFundUpsert(
  payload: Record<string, unknown>,
  nonprofitId: string,
): Promise<AssistantActionResult> {
  const orgId = cleanString(nonprofitId);
  if (!orgId) return fail('An active organization is required.');

  const rawClass = cleanString(payload.net_asset_class);
  if (rawClass !== 'without_donor_restrictions' && rawClass !== 'with_donor_restrictions') {
    return fail('net_asset_class must be without_donor_restrictions or with_donor_restrictions.');
  }
  const netAssetClass: NetAssetClass = rawClass;

  let restrictionType: RestrictionType | null = null;
  let legacyType: 'unrestricted' | 'temporarily' | 'permanently' = 'unrestricted';
  let isBoardDesignated = false;

  if (netAssetClass === 'without_donor_restrictions') {
    legacyType = 'unrestricted';
    restrictionType = null;
    isBoardDesignated = Boolean(payload.is_board_designated);
  } else {
    const suppliedRestriction = cleanString(payload.restriction_type);
    if (suppliedRestriction && !RESTRICTION_TYPES.has(suppliedRestriction)) {
      return fail(
        'restriction_type must be time, purpose, time_and_purpose, or perpetual for restricted funds.',
      );
    }
    restrictionType = (suppliedRestriction as RestrictionType | null) ?? 'purpose';
    legacyType = restrictionType === 'perpetual' ? 'permanently' : 'temporarily';
    isBoardDesignated = false;
  }

  const hasBalance =
    payload.balance !== undefined && payload.balance !== null && payload.balance !== '';
  let balance: number | null = null;
  if (hasBalance) {
    const parsed = typeof payload.balance === 'string' ? Number(payload.balance) : payload.balance;
    if (typeof parsed !== 'number' || !Number.isFinite(parsed) || parsed < 0) {
      return fail('Fund balance must be a non-negative dollar amount.');
    }
    balance = Math.round(parsed * 100) / 100;
  }

  const rawStatus = cleanString(payload.status);
  if (rawStatus && !FUND_STATUSES.has(rawStatus)) {
    return fail('Fund status must be active or closed.');
  }

  const rawExpires = cleanString(payload.expires_at);
  if (rawExpires && !ISO_DATE.test(rawExpires.slice(0, 10))) {
    return fail('expires_at must be formatted as YYYY-MM-DD.');
  }
  const expiresAt = rawExpires ? rawExpires.slice(0, 10) : null;

  const listRes = await financialsFundsApi.listFunds(orgId);
  if (listRes.error) {
    return fail(`Could not read organization funds: ${errorReason(listRes.error, 'read failed')}.`);
  }
  const existingRows = Array.isArray(listRes.data)
    ? (listRes.data as Record<string, unknown>[])
    : [];

  const fundId = cleanString(payload.fund_id);
  const inputName = cleanString(payload.name);

  const byId = fundId
    ? (existingRows.find((f) => cleanString(f.id)?.toLowerCase() === fundId.toLowerCase()) ?? null)
    : null;
  const byName =
    !byId && inputName
      ? (existingRows.find((f) => cleanString(f.name)?.toLowerCase() === inputName.toLowerCase()) ??
        null)
      : null;
  const matched = byId ?? byName;

  const resolvedName = inputName ?? (matched ? cleanString(matched.name) : null);
  if (!resolvedName) {
    return fail('A fund name is required.');
  }

  let savedRow: Record<string, unknown> | null = null;
  if (matched) {
    const targetId = cleanString(matched.id);
    if (!targetId) return fail('Matched fund is missing a valid id.');
    const patch: Record<string, unknown> = {
      name: resolvedName,
      net_asset_class: netAssetClass,
      restriction_type: restrictionType,
      type: legacyType,
      is_board_designated: isBoardDesignated,
      updated_at: new Date().toISOString(),
      ...(balance !== null ? { balance } : {}),
      ...(rawStatus ? { status: rawStatus } : {}),
      ...(payload.designation_label !== undefined
        ? { designation_label: cleanString(payload.designation_label) }
        : {}),
      ...(payload.description !== undefined
        ? { description: cleanString(payload.description) }
        : {}),
      ...(payload.program_id !== undefined ? { program_id: cleanString(payload.program_id) } : {}),
      ...(payload.expires_at !== undefined ? { expires_at: expiresAt } : {}),
    };
    const upd = await api.updateWhere(
      'nonprofit_funds',
      { id: targetId, nonprofit_id: orgId },
      patch,
    );
    if (upd.error) {
      return fail(
        `Could not update fund "${resolvedName}": ${errorReason(upd.error, 'update refused')}. Nothing changed.`,
      );
    }
    savedRow = { ...matched, ...patch, id: targetId };
  } else {
    const createPayload: Record<string, unknown> = {
      nonprofit_id: orgId,
      name: resolvedName,
      net_asset_class: netAssetClass,
      restriction_type: restrictionType,
      type: legacyType,
      is_board_designated: isBoardDesignated,
      balance: balance ?? 0,
      status: rawStatus ?? 'active',
      ...(cleanString(payload.designation_label)
        ? { designation_label: cleanString(payload.designation_label) }
        : {}),
      ...(cleanString(payload.description)
        ? { description: cleanString(payload.description) }
        : {}),
      ...(cleanString(payload.program_id) ? { program_id: cleanString(payload.program_id) } : {}),
      ...(expiresAt ? { expires_at: expiresAt } : {}),
    };
    const created = await financialsFundsApi.createFund(createPayload);
    savedRow = extractSavedRow(created.data);
    if (created.error || !savedRow) {
      return fail(
        `Could not create fund "${resolvedName}": ${errorReason(created.error, 'create refused')}. Nothing changed.`,
      );
    }
  }

  const workspaceFileId = cleanString(payload.workspace_file_id);
  const evidenceQuote = cleanString(payload.evidence_quote);
  const sourceLocation = cleanString(payload.source_location);

  if (workspaceFileId || evidenceQuote || sourceLocation) {
    const resolvedBalance =
      balance ?? (typeof savedRow.balance === 'number' ? savedRow.balance : 0);
    const factRes = await orgAssertionsApi.recordFact({
      nonprofitId: orgId,
      entityDomain: 'financials',
      fieldKey: slugFieldKey(resolvedName),
      valueScalar: String(resolvedBalance),
      valueStructured: {
        fund_id: cleanString(savedRow.id),
        name: resolvedName,
        net_asset_class: netAssetClass,
        restriction_type: restrictionType,
        type: legacyType,
        is_board_designated: isBoardDesignated,
        balance: resolvedBalance,
        workspace_file_id: workspaceFileId,
        evidence_quote: evidenceQuote,
        source_location: sourceLocation,
      },
      sourceRecordId: workspaceFileId,
      supersessionReason: 'subsequent_filing',
    });
    if (factRes.error) {
      return fail(
        `Fund "${resolvedName}" saved, but provenance assertion failed: ${errorReason(factRes.error, 'assertion refused')}.`,
      );
    }
  }

  const classLabel =
    netAssetClass === 'with_donor_restrictions'
      ? `with donor restrictions (${restrictionType})`
      : isBoardDesignated
        ? 'without donor restrictions (board-designated)'
        : 'without donor restrictions';
  const balText = balance !== null ? ` at ${fmtDollars(balance)}` : '';
  const verb = matched ? 'Updated' : 'Created';

  return {
    success: true,
    data: savedRow,
    message: `${verb} fund **${resolvedName}** (${classLabel})${balText}.`,
  };
}
