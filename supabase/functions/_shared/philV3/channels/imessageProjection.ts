/**
 * Projecting one Phil turn into Apple iMessage bubbles, workspace deep links,
 * and role-aware onboarding replies (Edge / Deno runtime).
 * Pure. No I/O, no provider, no DB, no env. No `any`. No em dashes.
 */

import { scrubTier2ChannelEgress } from './channelDlp.ts';
import { flattenMarkdownTablesForImessage } from './imessageTableFormat.ts';
import { detectCommunityLanguage } from '../../imessageFormsAndInvites.ts';

export { flattenMarkdownTablesForImessage };
import {
  buildWorkItemApprovalLink,
  firstStagedWorkItemId,
  shouldWithhold,
  SMS_WORKSPACE_POINTER,
  sourceLineFor,
  stagedLineFor,
  type SmsProjection,
  type SmsProjectionInput,
} from './smsProjection.ts';

export const IMESSAGE_PART_CHARS = 2000;
export const IMESSAGE_MAX_PARTS = 2;
export const IMESSAGE_VERIFY_BASE_URL =
  'https://mindlight.studio/dashboard?tab=verification:identity';
export const IMESSAGE_DASHBOARD_BASE_URL = 'https://mindlight.studio/dashboard';
export const IMESSAGE_DONOR_PORTAL_URL = 'https://mindlight.studio/donor';
export const IMESSAGE_MAP_URL = 'https://mindlight.studio/map';

export type ImessageOnboardingRole = 'nonprofit' | 'donor' | 'funder';
export type WorkspaceTabSlug =
  | 'home'
  | 'grants'
  | 'programs'
  | 'donors'
  | 'financials'
  | 'verification:identity'
  | 'discovery-map'
  | 'campaigns'
  | 'phil';

export interface ImessageProjectionInput extends SmsProjectionInput {
  readonly workspaceLink?: string | null;
  readonly skillId?: string | null;
  readonly hipaaOrConfidentialMode?: boolean;
}

/** Build a canonical Mind Light dashboard deep link for a workspace surface. */
export function buildWorkspaceDeepLink(
  tab: WorkspaceTabSlug,
  params?: Readonly<Record<string, string | null | undefined>>,
): string {
  const query = new URLSearchParams();
  query.set('tab', tab);
  if (params) {
    for (const [key, val] of Object.entries(params)) {
      const trimmed = typeof val === 'string' ? val.trim() : '';
      if (trimmed.length > 0) query.set(key, trimmed);
    }
  }
  const qs = query.toString().replace(/tab=verification%3Aidentity/, 'tab=verification:identity');
  return `${IMESSAGE_DASHBOARD_BASE_URL}?${qs}`;
}

const CONNECT_STACK_DEEP_LINK_RE =
  /https:\/\/mindlight\.studio\/dashboard\?[^\s)"'<>]*connectStack=[^\s)"'<>]*/i;
const VAULT_CONNECT_DEEP_LINK_RE =
  /https:\/\/mindlight\.studio\/dashboard\?[^\s)"'<>]*vaultConnect=[^\s)"'<>]*/i;
const GENERIC_HOME_TAB_URL_RE =
  /https:\/\/mindlight\.studio\/dashboard\?tab=home(?![&a-z0-9_=-])/gi;

/** Extract a `?connectStack=` or `?vaultConnect=` dashboard deep link from turn prose. */
export function extractInlineConnectorDeepLink(text: string | null | undefined): string | null {
  if (typeof text !== 'string' || text.length === 0) return null;
  const stackMatch = text.match(CONNECT_STACK_DEEP_LINK_RE);
  if (stackMatch) return stackMatch[0].replace(/[.,;!?]+$/, '');
  const vaultMatch = text.match(VAULT_CONNECT_DEEP_LINK_RE);
  if (vaultMatch) return vaultMatch[0].replace(/[.,;!?]+$/, '');
  return null;
}

function isConnectorHandoffUrl(url: string | null | undefined): boolean {
  return typeof url === 'string' && /[?&](?:connectStack|vaultConnect)=/i.test(url);
}

function appendWorkItemToLink(link: string, workItemId: string | null): string {
  if (!workItemId || !link.startsWith('https://mindlight.studio/') || /[?&]workItem=/.test(link)) {
    return link;
  }
  const sep = link.includes('?') ? '&' : '?';
  return `${link}${sep}workItem=${encodeURIComponent(workItemId)}`;
}

/** Resolve the Mind Light workspace deep link from explicit link, connector handoff, skill/actions, or citations. */
export function resolveTurnWorkspaceDeepLink(input: ImessageProjectionInput): string | null {
  const workItem = firstStagedWorkItemId(input.stagedActions);
  const workItemParams = workItem ? { workItem } : undefined;
  const explicit = typeof input.workspaceLink === 'string' ? input.workspaceLink.trim() : '';
  const inlineConnector = extractInlineConnectorDeepLink(input.text);
  if (isConnectorHandoffUrl(explicit)) {
    return appendWorkItemToLink(explicit, workItem);
  }
  if (inlineConnector) {
    return appendWorkItemToLink(inlineConnector, workItem);
  }
  if (explicit.startsWith('https://mindlight.studio/')) {
    return appendWorkItemToLink(explicit, workItem);
  }

  const intentText = [input.skillId ?? '', ...(input.stagedActions ?? []).map((a) => a.title)]
    .join(' ')
    .replace(/[_-]+/g, ' ')
    .toLowerCase();

  if (/\b(?:grant|loi|opportunity|funder|award|obligation)\b/.test(intentText))
    return buildWorkspaceDeepLink('grants', workItemParams);
  if (/\b(?:program|inventory|beneficiar|outcome|shift|volunteer)\b/.test(intentText))
    return buildWorkspaceDeepLink('programs', workItemParams);
  if (/\b(?:donor|donation|stewardship|appeal|gift)\b/.test(intentText))
    return buildWorkspaceDeepLink('donors', workItemParams);
  if (/\b(?:finance|financial|expense|transaction|payroll|ledger|budget)\b/.test(intentText))
    return buildWorkspaceDeepLink('financials', workItemParams);
  if (/\b(?:campaign|event)\b/.test(intentText))
    return buildWorkspaceDeepLink('campaigns', workItemParams);
  if (/\b(?:map|discovery)\b/.test(intentText))
    return buildWorkspaceDeepLink('discovery-map', workItemParams);
  if (/\b(?:mission|onboard|verify|compliance|ein|990)\b/.test(intentText))
    return buildWorkspaceDeepLink('verification:identity', workItemParams);

  for (const c of input.citations) {
    if (c.kind === 'opportunity') return buildWorkspaceDeepLink('grants', workItemParams);
    if (c.kind === 'program')
      return buildWorkspaceDeepLink('programs', { programId: c.programId, ...workItemParams });
    if (c.kind === 'outcome') return buildWorkspaceDeepLink('programs', workItemParams);
    if (c.kind === 'donation') return buildWorkspaceDeepLink('donors', workItemParams);
    if (c.kind === 'ledger') return buildWorkspaceDeepLink('financials', workItemParams);
    if (c.kind === 'nonprofit')
      return buildWorkspaceDeepLink('verification:identity', workItemParams);
  }
  if (workItem) return buildWorkItemApprovalLink(workItem);
  return null;
}

/** Build the clickable one-tap phone verification deep link for an iMessage caller. */
export function buildImessageVerifyLink(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.length === 0) return IMESSAGE_VERIFY_BASE_URL;
  return `${IMESSAGE_VERIFY_BASE_URL}&verifyPhone=${encodeURIComponent(trimmed)}`;
}

/**
 * Classify an unverified caller's reply so Phil can point them to the right
 * onboarding door. Self-identification selects the onboarding instructions
 * only and never grants access to private workspace records.
 */
export function detectOnboardingRole(prompt: string): ImessageOnboardingRole | null {
  const normalized = prompt.trim().toLowerCase();
  if (normalized.length === 0) return null;

  if (
    /^1(?:\b|[).:\s])/.test(normalized) ||
    /\b(?:nonprofit|non-profit|501\s*\(?c\)?\s*\(?3\)?|charity|organization)\b/.test(normalized)
  ) {
    return 'nonprofit';
  }

  if (
    /^2(?:\b|[).:\s])/.test(normalized) ||
    /\b(?:donor|donated|donation|receipt|receipts|give|giving|supporter)\b/.test(normalized)
  ) {
    return 'donor';
  }

  if (
    /^3(?:\b|[).:\s])/.test(normalized) ||
    /\b(?:funder|foundation|grantmaker|grantor|program officer)\b/.test(normalized)
  ) {
    return 'funder';
  }

  return null;
}

/**
 * Build the iMessage reply for a phone number no profile holds as its
 * protected, verified binding (`profiles.phone_number`). Always includes a
 * clickable verification link so the caller can verify directly from their
 * phone. It promises nothing the text channel cannot do: no email code is
 * ever sent from here.
 */
export function buildUnknownNumberReply(phone: string, prompt: string = ''): string[] {
  const verifyLink = buildImessageVerifyLink(phone);
  const role = detectOnboardingRole(prompt);

  if (role === 'nonprofit') {
    return [
      `Welcome to Mind Light. To connect this iPhone to your nonprofit workspace so we can work on your grants, compliance, and donor records here:\n\nOption A (Right here in iMessage):\nReply with your full name, nonprofit name, 9-digit EIN, and work email (for example: Jane Doe, Bay Area Youth Arts, 94-1234567, jane@baya.org) and I will try again to set up your workspace here.\n\nOption B (One-tap web link):\n1. Tap to verify your number: ${verifyLink}\n2. Enter the 6-digit code we text you.\n\nOnce verified, text me back and your web workspace and iMessage will stay in sync.`,
    ];
  }
  if (role === 'donor') {
    return [
      `Welcome to Mind Light. For your security, I only share contribution history and tax receipts after your phone number is verified.\n\n• Donor portal and receipts: ${IMESSAGE_DONOR_PORTAL_URL}\n• Workspace phone verification: ${verifyLink}\n\nVerify your number and text me again anytime.`,
    ];
  }
  if (role === 'funder') {
    return [
      `Welcome to Mind Light. You can explore verified California nonprofits and public 990 profiles at ${IMESSAGE_MAP_URL}.\n\nIf you are signing in to a workspace to review grants or verify your phone, tap here: ${verifyLink}\n\nOnce verified, text me again and we will pick right up.`,
    ];
  }
  const lang = detectCommunityLanguage(prompt);
  if (lang === 'es') {
    return [
      `Hola, soy Phil de Mind Light. Aun no reconozco este numero.\n\nToque aqui para verificar su telefono en un paso:\n${verifyLink}\n\nTambien puede enviar una nota de voz en su idioma o compartir el mapa comunitario:\n${IMESSAGE_MAP_URL}`,
    ];
  }
  if (lang === 'zh') {
    return [
      `您好，我是 Mind Light 的 Phil。我尚未识别此号码。\n\n点击下方一键验证您的手机号：\n${verifyLink}\n\n您也可以直接发送任何语言的语音消息，或分享公益地图链接：\n${IMESSAGE_MAP_URL}`,
    ];
  }
  if (lang === 'tl') {
    return [
      `Kumusta, ako si Phil mula sa Mind Light. Hindi ko pa nakikilala ang numerong ito.\n\nI-tap dito upang i-verify ang iyong telepono:\n${verifyLink}\n\nMaaari ka ring magpadala ng voice note sa iyong wika o ibahagi ang community map:\n${IMESSAGE_MAP_URL}`,
    ];
  }
  if (lang === 'vi' || lang === 'ko' || lang === 'ar') {
    return [
      `Hi, this is Phil from Mind Light. Tap here to verify your phone in one step:\n${verifyLink}\n\nVoice-first multilingual support: reply with text or a voice note in your preferred language anytime.\nInvite & community map: ${IMESSAGE_MAP_URL}`,
    ];
  }
  return [
    `Hi, this is Phil from Mind Light. I do not recognize this number yet.\n\nTap here to verify your phone in one step:\n${verifyLink}\n\nOr reply with a number (or send a voice note in any language) so I can point you to the right door:\n1) Nonprofit team\n2) Donor\n3) Funder or Foundation\n\nShare or explore verified nonprofits: ${IMESSAGE_MAP_URL}`,
  ];
}

/**
 * Remove em dashes and en dashes from outbound text so responses never contain
 * U+2014 or U+2013. Word/number ranges become a plain hyphen (`-`);
 * clause separators become `, `.
 */
export function stripEmDashes(text: string): string {
  return text
    .replace(/([A-Za-z0-9])[\u2014\u2013]([A-Za-z0-9])/g, '$1-$2')
    .replace(/([,:;.?!])\s*[\u2014\u2013]+\s*/g, '$1 ')
    .replace(/\s*[\u2014\u2013]+\s*/g, ', ')
    .replace(/,\s*,/g, ',');
}

/**
 * Clean markdown syntax that iMessage does not parse while preserving paragraph
 * breaks, bullet lists, numbered steps, and clickable URLs.
 */
export function formatForImessage(text: string): string {
  const normalized = flattenMarkdownTablesForImessage(
    text.replace(/\r\n/g, '\n').replace(/```[\s\S]*?```/g, (block) =>
      block
        .replace(/^```[^\n]*\n?/, '')
        .replace(/```$/, '')
        .trim(),
    ),
  );
  return stripEmDashes(
    normalized
      .replace(/^\s*#{1,6}\s+/gm, '')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label: string, url: string) => {
        const cleanLabel = label.trim();
        const cleanUrl = url.trim();
        return cleanLabel === cleanUrl ? cleanUrl : `${cleanLabel} (${cleanUrl})`;
      })
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`~]/g, '')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  );
}

/**
 * Split a body into iMessage-sized bubbles on paragraph, line, or word
 * boundaries. Never splits mid-word unless a single token exceeds `partChars`.
 */
export function segmentImessage(body: string, partChars: number = IMESSAGE_PART_CHARS): string[] {
  const trimmed = body.trim();
  if (trimmed.length === 0) return [];
  if (trimmed.length <= partChars) return [trimmed];

  const parts: string[] = [];
  let rest = trimmed;
  while (rest.length > partChars) {
    const window = rest.slice(0, partChars + 1);
    const paraCut = window.lastIndexOf('\n\n');
    const lineCut = window.lastIndexOf('\n');
    const wordCut = window.lastIndexOf(' ');
    const minCut = Math.floor(partChars * 0.4);
    const cut =
      paraCut >= minCut ? paraCut : lineCut >= minCut ? lineCut : wordCut > 0 ? wordCut : partChars;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest.length > 0) parts.push(rest);
  return parts;
}

/** Maximum conversational bubbles one multi-thought reply splits into before folding. */
export const IMESSAGE_MAX_BUBBLES = 4;

const LIST_BLOCK_RE = /^(?:[-•*]|\d+[.)])\s+/m;
const SENTENCE_END_RE = /[.?!]["')\]}]*$/;

function isHeaderOrLeadIn(block: string): boolean {
  const trimmed = block.trim();
  if (!trimmed || trimmed.includes('\n')) return trimmed.endsWith(':');
  if (trimmed.endsWith(':')) return true;
  return trimmed.length <= 55 && !SENTENCE_END_RE.test(trimmed);
}

/**
 * Group raw `\n\n` paragraphs into natural conversational thought units so
 * short headers stay attached to their bullet lists while distinct sentences
 * and paragraphs become separate iMessage bubbles of varying length.
 */
export function splitConversationalBubbles(prose: string): string[] {
  const rawBlocks = prose
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);
  if (rawBlocks.length <= 1) return rawBlocks;

  const grouped: string[] = [];
  let i = 0;
  while (i < rawBlocks.length) {
    let current = rawBlocks[i];
    while (
      i + 1 < rawBlocks.length &&
      (isHeaderOrLeadIn(current) ||
        (LIST_BLOCK_RE.test(current) &&
          LIST_BLOCK_RE.test(rawBlocks[i + 1]) &&
          current.length + rawBlocks[i + 1].length <= 600))
    ) {
      i += 1;
      current = `${current}\n\n${rawBlocks[i]}`;
    }
    grouped.push(current);
    i += 1;
  }

  if (grouped.length <= IMESSAGE_MAX_BUBBLES) return grouped;
  const head = grouped.slice(0, IMESSAGE_MAX_BUBBLES - 1);
  const tail = grouped.slice(IMESSAGE_MAX_BUBBLES - 1).join('\n\n');
  return [...head, tail];
}

/**
 * Project one turn into iMessage bubbles.
 *
 * Preserves multi-line formatting and splits multi-paragraph conversational
 * replies into natural, variable-length bubbles while guaranteeing that
 * withheld verdicts never leak figures and that source attribution and
 * staged-action links survive truncation.
 */
export function projectTurnToImessage(input: ImessageProjectionInput): SmsProjection {
  const stagedCount = Math.max(input.stagedActionCount, (input.stagedActions ?? []).length);
  const workItem = firstStagedWorkItemId(input.stagedActions);
  const explicitLink = typeof input.workspaceLink === 'string' ? input.workspaceLink.trim() : '';
  const inlineConnectorLink = extractInlineConnectorDeepLink(input.text);
  const primaryExplicitLink = isConnectorHandoffUrl(explicitLink)
    ? explicitLink
    : (inlineConnectorLink ?? explicitLink);
  const effectiveWorkspaceLink =
    primaryExplicitLink.length > 0
      ? appendWorkItemToLink(primaryExplicitLink, workItem)
      : workItem
        ? buildWorkItemApprovalLink(workItem)
        : undefined;
  if (input.hipaaOrConfidentialMode === true) {
    const dlp = scrubTier2ChannelEgress({
      text: input.text,
      hipaaOrConfidentialMode: true,
      workspaceLink: effectiveWorkspaceLink,
      stagedActionCount: stagedCount,
      citationCount: input.citations.length,
    });
    return { parts: segmentImessage(dlp.text), truncated: false, withheld: true };
  }

  if (shouldWithhold(input.verdict)) {
    return {
      parts: [
        `I could not verify that against your records, so I am not going to guess. ${SMS_WORKSPACE_POINTER}`,
      ],
      truncated: false,
      withheld: true,
    };
  }

  const dlp = scrubTier2ChannelEgress({
    text: input.text,
    workspaceLink: effectiveWorkspaceLink,
    stagedActionCount: stagedCount,
    citationCount: input.citations.length,
  });
  if (dlp.pointerOnly) {
    return { parts: segmentImessage(dlp.text), truncated: false, withheld: true };
  }

  const formattedProse = formatForImessage(dlp.text);
  const hasSpecificRecordCitation = input.citations.some(
    (c) => c.kind !== 'nonprofit' && c.kind !== 'assertion',
  );
  const hasExplicitSurfaceTarget =
    hasSpecificRecordCitation ||
    Boolean(primaryExplicitLink.length > 0) ||
    Boolean(input.skillId && input.skillId !== 'assist');
  const source = hasSpecificRecordCitation ? sourceLineFor(input.citations) : '';
  const staged = stagedLineFor(input);
  const deepLink = hasExplicitSurfaceTarget ? resolveTurnWorkspaceDeepLink(input) : null;
  const connectorDeepLink = isConnectorHandoffUrl(deepLink) ? deepLink : null;
  const prose =
    connectorDeepLink && !isConnectorHandoffUrl(formattedProse)
      ? formattedProse.replace(GENERIC_HOME_TAB_URL_RE, connectorDeepLink)
      : formattedProse;
  const workspaceLine =
    deepLink &&
    input.stagedActionCount === 0 &&
    (connectorDeepLink
      ? !isConnectorHandoffUrl(prose)
      : !prose.includes('https://mindlight.studio/dashboard'))
      ? `Open in Mind Light: ${deepLink}`
      : '';

  const suffix = [source, staged, workspaceLine].filter((piece) => piece.length > 0).join('\n\n');
  const budget = IMESSAGE_PART_CHARS * IMESSAGE_MAX_PARTS;

  if (prose.length === 0) {
    const only = suffix.length > 0 ? suffix : 'I do not have an answer for that yet.';
    return { parts: segmentImessage(only), truncated: false, withheld: false };
  }

  const joined = suffix.length > 0 ? `${prose}\n\n${suffix}` : prose;
  if (joined.length <= budget) {
    const bubbles = splitConversationalBubbles(prose);
    if (bubbles.length <= 1) {
      return { parts: segmentImessage(joined), truncated: false, withheld: false };
    }
    const withSuffix = [...bubbles];
    if (suffix.length > 0) {
      const lastIdx = withSuffix.length - 1;
      withSuffix[lastIdx] = `${withSuffix[lastIdx]}\n\n${suffix}`;
    }
    const parts = withSuffix.flatMap((b) => segmentImessage(b, IMESSAGE_PART_CHARS));
    return { parts, truncated: false, withheld: false };
  }

  const tail = [suffix, SMS_WORKSPACE_POINTER].filter((piece) => piece.length > 0).join('\n\n');
  const room = budget - tail.length - 2;
  if (room <= 0) {
    return { parts: segmentImessage(tail), truncated: true, withheld: false };
  }
  const head = segmentImessage(prose, room)[0] ?? '';
  return {
    parts: segmentImessage(`${head}\n\n${tail}`),
    truncated: true,
    withheld: false,
  };
}
