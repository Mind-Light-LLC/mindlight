/**
 * Air-gapped connector setup & multi-tool stack staging read tool for Phil (Edge / Deno).
 *
 * Checks live connection status strictly through the audited `get_integration_status`
 * capability (never touching secret storage and never issuing outbound HTTP calls)
 * and prepares single-tool (`?vaultConnect=`) or multi-tool (`?connectStack=`) setup
 * metadata with custody intent (`mirrored` vs `adopted`) for Workspace Chat & iMessage.
 * No cross-runtime import. No `any`. No em dashes.
 */

import {
  connectorSyncSummaryFor,
  type ConnectorSetupAuthMode,
  findMatchingConnectorStatusRow,
  isExplicitConnectorConnectQuestion,
  normalizeConnectorAuthMode,
  parseVaultConnectUrlToDraftAction,
  resolveConnectorAuthMode,
} from '../../phil/connectorSetupAuth.ts';
import { aggregateSource } from './citableReads.ts';
import {
  buildConnectStackUrl,
  buildVaultConnectUrl,
  CONNECTOR_SETUP_CATALOG,
  type ConnectorCatalogEntry,
  type ConnectorCustodyMode,
  type ConnectorSetupAuthKind,
  findCatalogConnectorsInText,
  normalizeCustodyMode,
  parseConnectStackParam,
  resolveConnectorCatalogEntry,
} from './connectorSetupCatalog.ts';
import type {
  AgentReadTool,
  ReadToolContext,
  ReadToolResult,
  RegistryInvoke,
  RetrievedSource,
} from './types.ts';

export {
  buildConnectStackUrl,
  buildVaultConnectUrl,
  CONNECTOR_SETUP_CATALOG,
  type ConnectorCatalogEntry,
  type ConnectorCustodyMode,
  type ConnectorSetupAuthKind,
  type ConnectorSetupAuthMode,
  resolveConnectorAuthMode,
  resolveConnectorCatalogEntry,
};

export const CONNECT_INTEGRATION_TOOL_NAME = 'connect_integration' as const;

interface RequestedToolSpec {
  readonly entry: ConnectorCatalogEntry;
  custody: ConnectorCustodyMode;
  explicitCustody: boolean;
}

function parseRequestedTools(args: Record<string, unknown>): RequestedToolSpec[] {
  const byKey = new Map<string, RequestedToolSpec>();
  const topCustodyRaw = typeof args.custody === 'string' ? args.custody.trim() : '';
  const addOne = (rawName: unknown, itemCustodyRaw?: unknown): void => {
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    if (!name) return;
    const entry = resolveConnectorCatalogEntry(name);
    const hasExplicit =
      (typeof itemCustodyRaw === 'string' && itemCustodyRaw.trim().length > 0) ||
      topCustodyRaw.length > 0;
    const custody = normalizeCustodyMode(itemCustodyRaw ?? topCustodyRaw, entry.defaultCustody);
    const existing = byKey.get(entry.providerKey);
    if (!existing) {
      byKey.set(entry.providerKey, { entry, custody, explicitCustody: hasExplicit });
    } else if (!existing.explicitCustody && hasExplicit) {
      existing.custody = custody;
      existing.explicitCustody = true;
    }
  };

  if (typeof args.provider === 'string' && args.provider.trim().length > 0) addOne(args.provider);
  if (Array.isArray(args.providers)) {
    for (const item of args.providers) {
      if (typeof item === 'string') addOne(item);
      else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        addOne(obj.provider ?? obj.name ?? obj.slug, obj.custody);
      }
    }
  }
  return [...byKey.values()];
}

export function createConnectorSetupReadTool(invoke: RegistryInvoke): AgentReadTool {
  return {
    capabilityName: 'get_integration_status',
    tool: {
      name: CONNECT_INTEGRATION_TOOL_NAME,
      description:
        'Check connection status for one external tool (`provider`, e.g. "givebutter", "quickbooks", "submittable", "google") or a multi-tool stack (`providers`, e.g. bank and accounting -> `[{ provider: "plaid" }, { provider: "quickbooks" }]`, with optional `custody` of "mirrored" or "adopted") across all 88+ catalog connectors and stage the inline Connect card in Web chat (never print raw mindlight.studio URLs in Web chat) or deep-link metadata for SMS/iMessage. Call this whenever the user asks to connect, log in to, sign in to, or show a connector (for example, "help me log in to givebutter" or "actually just show me quickbooks"), OR when the user asks about a data category (financials/books, donors/giving, grants, files/email) and the workspace has no live records for that category yet so the inline Connect card appears immediately. Never touches credentials directly.',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: [],
        properties: {
          provider: {
            type: 'string',
            description: 'Single platform name, e.g. "submittable" or "quickbooks".',
          },
          custody: {
            type: 'string',
            enum: ['mirrored', 'adopted'],
            description: '"mirrored" keeps vendor as system of record; "adopted" ports records in.',
          },
          providers: {
            type: 'array',
            description: 'Multi-tool stack when the user lists multiple tools.',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['provider'],
              properties: {
                provider: { type: 'string', description: 'Platform name or slug.' },
                custody: { type: 'string', enum: ['mirrored', 'adopted'] },
              },
            },
          },
        },
      },
    },
    async run(args: Record<string, unknown>, ctx: ReadToolContext): Promise<ReadToolResult> {
      const requested = parseRequestedTools(args);
      if (requested.length === 0) {
        return { ok: false, payload: { error: 'provider is required' }, retrieved: [] };
      }
      const statusResult = await invoke('get_integration_status', {}, ctx.capabilityContext);
      const stack = requested.map(({ entry, custody }) => {
        const match = statusResult.ok
          ? findMatchingConnectorStatusRow(statusResult.data, entry)
          : {
              connected: false,
              status: 'not_connected',
              accountName: null,
              lastSyncAt: null,
              schemaCatalog: undefined,
            };
        return {
          providerKey: entry.providerKey,
          providerName: entry.providerName,
          domain: entry.domain,
          authKind: entry.authKind,
          authMode: entry.authMode,
          custody,
          connected: match.connected,
          status: match.status,
          ...(match.accountName ? { accountName: match.accountName } : {}),
          ...(match.lastSyncAt ? { lastSyncAt: match.lastSyncAt } : {}),
          ...(match.schemaCatalog !== undefined ? { schema_catalog: match.schemaCatalog } : {}),
          syncSummary: connectorSyncSummaryFor(entry.authKind),
          csvImportTab: entry.csvImportTab,
          vaultConnectUrl: !match.connected ? buildVaultConnectUrl(entry, custody) : null,
          csvImportUrl: `https://mindlight.studio/dashboard?tab=${entry.csvImportTab}`,
        };
      });

      const primary = stack[0];
      const isMulti = stack.length > 1;
      const connectedCount = stack.filter((s) => s.connected).length;
      const disconnectedCount = stack.length - connectedCount;
      const allConnected = disconnectedCount === 0;
      const connectStackUrl = buildConnectStackUrl(stack);
      const vaultConnectUrl = !isMulti
        ? primary.vaultConnectUrl
        : (stack.find((s) => !s.connected)?.vaultConnectUrl ?? null);
      const hasBrowserLogin = stack.some((s) => !s.connected && s.authMode === 'browser_login');
      const guidance = isMulti
        ? `Stack checked (${connectedCount} of ${stack.length} connected). Cite [aggregate:connect_integration] and summarize each tool (${stack.map((s) => `${s.providerName}: ${s.connected ? 'connected' : 'not connected'}, ${s.custody}`).join('; ')}).${hasBrowserLogin ? ' For browser-login tools, lead with clicking Connect on the card below so Phil signs in securely and pulls records automatically (mention CSV upload only as an optional quiet fallback, never lead with "Step 1: Export CSV").' : ''} In Web chat, refer directly to the inline Connect card below and NEVER print raw mindlight.studio URLs in prose. In SMS/iMessage only, share the connectStackUrl field.`
        : primary.connected
          ? `${primary.providerName} is already connected (${primary.status}, ${primary.custody}). Cite [aggregate:connect_integration] and offer to read synced records.`
          : primary.authMode === 'browser_login'
            ? `${primary.providerName} is not connected yet (${primary.custody}). Cite [aggregate:connect_integration] and lead with clicking Connect on the ${primary.providerName} card below so Phil can sign in securely and pull records automatically. Mention CSV upload in ${primary.csvImportTab} only as an optional quiet fallback if they prefer not to connect directly, and NEVER lead with CSV export instructions (never "Step 1: Export CSV"). In Web chat, NEVER print raw mindlight.studio URLs in prose; in SMS/iMessage only, share the vaultConnectUrl field.`
            : `${primary.providerName} is not connected yet (${primary.custody}). Cite [aggregate:connect_integration] and tell the user they can ${primary.authKind === 'vault_credentials' ? `sign in securely using the ${primary.providerName} card below` : primary.authKind === 'plaid_link' ? `connect their bank account directly from the ${primary.providerName} card below` : `authorize ${primary.providerName} directly from the connect card below`} or upload a CSV export in ${primary.csvImportTab}. In Web chat, NEVER print raw mindlight.studio URLs in prose; in SMS/iMessage only, share the vaultConnectUrl field.`;

      const payload: Record<string, unknown> = {
        provider: primary.providerKey,
        providerKey: primary.providerKey,
        providerName: primary.providerName,
        domain: primary.domain,
        custody: primary.custody,
        stackCount: stack.length,
        connectedCount,
        disconnectedCount,
        connected: allConnected,
        connectionStatus: isMulti ? (allConnected ? 'connected' : 'not_connected') : primary.status,
        ...(!isMulti && primary.accountName ? { accountName: primary.accountName } : {}),
        ...(!isMulti && primary.lastSyncAt ? { lastSyncAt: primary.lastSyncAt } : {}),
        ...(!isMulti && primary.schema_catalog !== undefined
          ? { schema_catalog: primary.schema_catalog }
          : {}),
        authKind: primary.authKind,
        authMode: primary.authMode,
        syncSummary: primary.syncSummary,
        csvImportTab: primary.csvImportTab,
        csvImportUrl: primary.csvImportUrl,
        settingsUrl: 'https://mindlight.studio/dashboard?tab=settings',
        connectStackUrl,
        ...(vaultConnectUrl ? { vaultConnectUrl } : {}),
        stack,
        guidance,
      };
      const source = aggregateSource(CONNECT_INTEGRATION_TOOL_NAME, payload);
      return { ok: true, payload, retrieved: source ? [source] : [] };
    },
  };
}

const VALID_AUTH_KINDS: ReadonlySet<string> = new Set(['vault_credentials', 'oauth', 'plaid_link']);
const CONNECTOR_LOGIN_TRIGGER_RE =
  /\b(?:log\s*in(?:\s+to)?|log\s+into|sign\s*in(?:\s+to)?|sign\s+into|authenticate(?:\s+(?:with|to))?|authorize)\b/i;
const CONNECTOR_SHOW_TRIGGER_RE =
  /\b(?:(?:actually\s+)?(?:just\s+)?show\s+(?:me|us)|open(?:\s+up)?|pull\s+up)\b/i;
const CONNECTOR_DATA_QUERY_RE =
  /\b(?:balances?|transactions?|donors?|donations?|gifts?|expenses?|invoices?|bills?|grants?|reports?|revenue|cash|runway|burn|budget|ledger|accounts?|contacts?|emails?|files?|campaigns?|pledges?|payouts?|fees?)\b/i;
const CONNECTOR_UPLOAD_DISQUALIFIER_RE =
  /\b(?:upload(?:s|ing)?|import\s+(?:a|our|my)?\s*(?:csv|file|spreadsheet|document)|or\s+(?:google\s+drive|outlook|onedrive))\b/i;
const ANSWER_CONNECT_OFFER_RE =
  /\b(?:connect(?:\s+to)?\s+(?:your|one\s+of|any\s+of|a|an|the|[a-z0-9]+)|help\s+you\s+connect|would\s+you\s+like\s+(?:me\s+)?to\s+(?:help\s+you\s+)?connect|get\s+your\s+(?:actual\s+|live\s+)?[\w\s]{0,24}data\s+flowing|connect\s+(?:it|them|this|these)\s+(?:now|here|below|right\s+here)|using\s+the\s+[\w\s]{0,24}(?:connect|inline)\s+card\s+below)\b/i;
const MISSING_CATEGORY_DATA_RE =
  /\b(?:don'?t\s+have\s+(?:any\s+)?(?:live\s+|actual\s+)?(?:financial|bank|accounting|bookkeeping|transaction|donor|donation|giving|grant|email|file|document)|no\s+(?:live\s+|actual\s+)?(?:financial|bank|accounting|transactions?|donors?|donations?|gifts?|grants?|files?|documents?|emails?)\s+(?:on\s+file|recorded|synced|imported|yet|in\s+your\s+workspace)|not\s+live\s+books|zero\s+(?:transactions?|donations?|gifts?|grants?)\s+(?:on\s+file|recorded|synced)|haven'?t\s+connected\s+(?:your|any))\b/i;
// prettier-ignore
const MISSING_DATA_CATEGORY_DEFAULTS: ReadonlyArray<{ re: RegExp; providers: readonly string[] }> = [
  { re: /\b(?:finances?|financials?|transactions?|cash|burn|budget|ledger|books|accounting|bank|expenses?|revenue)\b/i, providers: ['quickbooks', 'plaid'] },
  { re: /\b(?:donors?|donations?|gifts?|giving|pledges?|fundrais\w*)\b/i, providers: ['givebutter', 'stripe', 'bloomerang'] },
  { re: /\b(?:grants?|funders?|foundations?|applications?|loi|rfp|nofo)\b/i, providers: ['submittable', 'instrumentl'] },
  { re: /\b(?:emails?|inbox|gmail|google\s+drive|documents?|files?|folders?)\b/i, providers: ['googledrive', 'google'] },
];

function buildDraftActionFromEntries(
  entries: readonly ConnectorCatalogEntry[],
): Record<string, unknown> | null {
  if (entries.length > 1) {
    const stack = entries.map((entry) => ({
      providerKey: entry.providerKey,
      providerName: entry.providerName,
      domain: entry.domain,
      authKind: entry.authKind,
      authMode: entry.authMode,
      custody: entry.defaultCustody,
      destinationTab: entry.csvImportTab,
      vaultConnectUrl: buildVaultConnectUrl(entry, entry.defaultCustody),
    }));
    return {
      kind: 'platform_connector_stack',
      connectStackUrl: buildConnectStackUrl(stack),
      stack,
    };
  }
  const entry = entries[0];
  if (!entry) return null;
  return {
    kind: 'platform_vault_login',
    providerKey: entry.providerKey,
    providerName: entry.providerName,
    domain: entry.domain,
    syncSummary: connectorSyncSummaryFor(entry.authKind),
    authKind: entry.authKind,
    authMode: entry.authMode,
    destinationTab: entry.csvImportTab,
  };
}

export function isConnectorSetupPromptTrigger(question: string): boolean {
  const cleaned = question.trim();
  if (!cleaned || cleaned.length > 220) return false;
  if (isExplicitConnectorConnectQuestion(cleaned)) return true;
  if (CONNECTOR_UPLOAD_DISQUALIFIER_RE.test(cleaned)) return false;
  if (CONNECTOR_LOGIN_TRIGGER_RE.test(cleaned)) return true;
  return CONNECTOR_SHOW_TRIGGER_RE.test(cleaned) && !CONNECTOR_DATA_QUERY_RE.test(cleaned);
}

function readSnippetField(snippet: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = snippet.match(new RegExp(`(?:^|,\\s*|:\\s*)${escaped}:\\s*([^,;()]+)`));
  return match?.[1]?.trim() || null;
}

export function extractConnectorSetupDraftAction(
  retrieved: readonly RetrievedSource[],
  answerText: string,
  question?: string,
  connectedProviders?: readonly string[],
): Record<string, unknown> | null {
  let checkedConnected = false;
  for (let i = retrieved.length - 1; i >= 0; i -= 1) {
    const src = retrieved[i];
    if (!src || src.label !== CONNECT_INTEGRATION_TOOL_NAME) continue;
    const stackCount = Number(readSnippetField(src.snippet, 'stackCount') ?? '1');
    const connected = readSnippetField(src.snippet, 'connected');
    if (connected === 'yes') {
      checkedConnected = true;
      continue;
    }
    if (stackCount > 1) {
      const stackMatch = src.snippet.match(
        /https:\/\/mindlight\.studio\/dashboard\?connectStack=([^\s;()]+)/i,
      );
      const parsed = stackMatch?.[1]
        ? parseConnectStackParam(stackMatch[1].replace(/,+$/, '').trim())
        : [];
      if (parsed.length > 0) {
        return {
          kind: 'platform_connector_stack',
          connectStackUrl: buildConnectStackUrl(parsed),
          stack: parsed,
        };
      }
      continue;
    }
    const authKind = readSnippetField(src.snippet, 'authKind');
    if (connected !== 'no' || !authKind || !VALID_AUTH_KINDS.has(authKind)) continue;
    const providerKey = readSnippetField(src.snippet, 'providerKey');
    const providerName = readSnippetField(src.snippet, 'providerName');
    const domain = readSnippetField(src.snippet, 'domain');
    if (!providerKey || !providerName || !domain) continue;
    const csvImportTab = readSnippetField(src.snippet, 'csvImportTab');
    const authMode = normalizeConnectorAuthMode(
      readSnippetField(src.snippet, 'authMode'),
      resolveConnectorCatalogEntry(providerKey).authMode,
    );
    return {
      kind: 'platform_vault_login',
      providerKey,
      providerName,
      domain,
      syncSummary: readSnippetField(src.snippet, 'syncSummary') ?? 'Opens a secure form',
      authKind,
      authMode,
      ...(csvImportTab ? { destinationTab: csvImportTab } : {}),
    };
  }
  const stackUrlMatch = answerText.match(
    /https?:\/\/mindlight\.studio\/dashboard\?[^\s)]*connectStack=([^\s)&]+)[^\s)]*/i,
  );
  if (stackUrlMatch?.[1]) {
    const parsed = parseConnectStackParam(stackUrlMatch[1].replace(/[.,;!?]+$/, ''));
    if (parsed.length > 0) {
      return {
        kind: 'platform_connector_stack',
        connectStackUrl: buildConnectStackUrl(parsed),
        stack: parsed,
      };
    }
  }
  const urlDraft = parseVaultConnectUrlToDraftAction(
    answerText,
    VALID_AUTH_KINDS,
    resolveConnectorCatalogEntry,
  );
  if (urlDraft) return urlDraft;
  const connectedSet = new Set((connectedProviders ?? []).map((p) => p.trim().toLowerCase()));
  if (!checkedConnected && question && isConnectorSetupPromptTrigger(question)) {
    const matches = findCatalogConnectorsInText(question).filter(
      (entry) => !connectedSet.has(entry.providerKey),
    );
    const staged = buildDraftActionFromEntries(matches);
    if (staged) return staged;
  }
  if (!checkedConnected && answerText.trim().length > 0) {
    const offersConnect = ANSWER_CONNECT_OFFER_RE.test(answerText);
    const reportsMissingData = MISSING_CATEGORY_DATA_RE.test(answerText);
    if (offersConnect) {
      const named = findCatalogConnectorsInText(answerText)
        .filter((entry) => !connectedSet.has(entry.providerKey))
        .slice(0, 4);
      const stagedNamed = buildDraftActionFromEntries(named);
      if (stagedNamed) return stagedNamed;
    }
    if (reportsMissingData) {
      const combined = `${question ?? ''} ${answerText}`;
      const category = MISSING_DATA_CATEGORY_DEFAULTS.find((c) => c.re.test(combined));
      if (category) {
        if (!category.providers.some((p) => connectedSet.has(p))) {
          return buildDraftActionFromEntries(category.providers.map(resolveConnectorCatalogEntry));
        }
        return null;
      }
      const named = findCatalogConnectorsInText(answerText)
        .filter((entry) => !connectedSet.has(entry.providerKey))
        .slice(0, 4);
      const stagedNamed = buildDraftActionFromEntries(named);
      if (stagedNamed) return stagedNamed;
    }
  }
  return null;
}
