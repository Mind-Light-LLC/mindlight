/**
 * Typed CustomEvent bridge between Donors stewardship surfaces and WorkspaceSidePortal,
 * paired with deterministic, zero-hallucination relationship-grounded generators so every
 * donor with recorded giving gets a warm, personal 1:1 note from the nonprofit's leader
 * referencing their gifts, campaigns, and programs. No em dashes.
 */

import type { SidePortalLiveDraftPayload } from '@features/phil';

export type { SidePortalLiveDraftPayload };
export const OPEN_SIDE_PORTAL_EVENT = 'ml-open-side-portal' as const;
export const CLOSE_DONOR_CARD_POPUP_EVENT = 'ml-close-donor-card-popup' as const;

export interface OpenSidePortalLiveDraftDetail {
  action?: 'open' | 'close' | 'toggle';
  tab?: 'launcher' | 'browser' | 'run_log' | 'setup' | 'artifact' | 'live_draft';
  backgroundOnly?: boolean;
  liveDraft?: SidePortalLiveDraftPayload;
}

export type StewardshipNoteKind = 'thank_you' | 'check_in' | 'welcome';
export type DonorDraftMode = 'note' | 'brief';

interface DonorRelationshipContext {
  orgName?: string | null;
  senderName?: string | null;
  senderTitle?: string | null;
  programNames?: readonly string[] | null;
  priorTouchSummary?: string | null;
}

export interface DonorGroundedRecord extends DonorRelationshipContext {
  id?: unknown;
  name?: string | null;
  firstName?: string | null;
  email?: string | null;
  totalGiven?: number | null;
  giftCount?: number | null;
  daysSinceLastGift?: number | null;
  lastGift?: string | null;
  firstGift?: string | null;
  latestUnthankedDonationId?: unknown;
  donationIds?: unknown[] | null;
  campaigns?: string[] | null;
  readiness?: { kind?: string; label?: string; reason?: string } | null;
  [key: string]: unknown;
}

export const STEWARDSHIP_SUBJECT_BY_KIND = {
  thank_you: 'Thank you',
  check_in: 'Checking in',
  welcome: 'Welcome',
} as const;
const KIND_PHRASE = {
  thank_you: 'thank-you message',
  check_in: 'check-in message',
  welcome: 'welcome message',
} as const;

const fmtUsd = (n: number): string => `$${Math.round(n || 0).toLocaleString('en-US')}`;

function fmtDate(iso: string | null | undefined): string | null {
  const parsed = iso ? new Date(iso) : null;
  return parsed && !Number.isNaN(parsed.getTime())
    ? parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null;
}

function firstNameOf(donor: DonorGroundedRecord): string {
  const explicit = (donor.firstName || '').trim();
  if (explicit) return explicit;
  const full = (donor.name || '').trim();
  return !full || full.toLowerCase() === 'anonymous' ? 'Friend' : full.split(/\s+/)[0] || 'Friend';
}

const displayNameOf = (d: DonorGroundedRecord): string =>
  (d.name || '').trim() || (d.email || '').trim() || 'Donor';

const cleanList = (items: readonly unknown[] | null | undefined): string[] =>
  Array.isArray(items)
    ? items.map((v) => (typeof v === 'string' ? v.trim() : '')).filter(Boolean)
    : [];

function joinNatural(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return items.length === 2
    ? `${items[0]} and ${items[1]}`
    : `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function resolveMeta(donor: DonorGroundedRecord, ctx?: DonorRelationshipContext) {
  return {
    orgName: (ctx?.orgName ?? donor.orgName ?? '').trim(),
    senderName: (ctx?.senderName ?? donor.senderName ?? '').trim(),
    senderTitle: (ctx?.senderTitle ?? donor.senderTitle ?? '').trim(),
    campaigns: cleanList(donor.campaigns).slice(0, 2),
    programNames: cleanList(ctx?.programNames ?? donor.programNames).slice(0, 2),
    priorTouchSummary: (ctx?.priorTouchSummary ?? donor.priorTouchSummary ?? '').trim(),
  };
}

function signOffBlock(closing: string, meta: ReturnType<typeof resolveMeta>): string {
  const roleAndOrg = [meta.senderTitle, meta.orgName].filter(Boolean).join(', ');
  if (meta.senderName && roleAndOrg) return `${closing}\n${meta.senderName}\n${roleAndOrg}`;
  if (meta.senderName) return `${closing}\n${meta.senderName}`;
  return meta.orgName
    ? `${closing}\n${meta.senderTitle || 'Leadership Team'}, ${meta.orgName}`
    : closing;
}

export function donorHasRecordedGiving(d: DonorGroundedRecord): boolean {
  return (
    Number(d.giftCount ?? 0) > 0 ||
    Number(d.totalGiven ?? 0) > 0 ||
    Boolean(d.donationIds?.length) ||
    Boolean(d.lastGift || d.firstGift) ||
    d.latestUnthankedDonationId != null
  );
}

export function buildDonorCitations(
  donor: DonorGroundedRecord,
  context?: DonorRelationshipContext,
): string[] {
  const out: string[] = [];
  const meta = resolveMeta(donor, context);
  const gifts = Math.max(0, Number(donor.giftCount ?? 0));
  const total = Math.max(0, Number(donor.totalGiven ?? 0));
  if (gifts > 0 && total > 0)
    out.push(
      `Giving ledger: ${gifts} recorded ${gifts === 1 ? 'gift' : 'gifts'} totaling ${fmtUsd(total)}`,
    );
  else if (total > 0) out.push(`Giving ledger: ${fmtUsd(total)} recorded total`);
  else if (gifts > 0)
    out.push(`Giving ledger: ${gifts} recorded ${gifts === 1 ? 'gift' : 'gifts'}`);

  const lastDate = fmtDate(donor.lastGift);
  const days = donor.daysSinceLastGift;
  if (lastDate) out.push(`Most recent gift recorded on ${lastDate}`);
  else if (typeof days === 'number' && days >= 0) {
    out.push(
      `Most recent gift recorded ${days === 0 ? 'today' : days === 1 ? '1 day ago' : `${days} days ago`}`,
    );
  }
  const firstDate = fmtDate(donor.firstGift);
  if (firstDate && firstDate !== lastDate) out.push(`First gift recorded on ${firstDate}`);
  if (meta.campaigns.length > 0) out.push(`Campaigns supported: ${meta.campaigns.join(', ')}`);
  if (meta.programNames.length > 0) out.push(`Active programs: ${meta.programNames.join(', ')}`);
  if (meta.priorTouchSummary) out.push(`Relationship log: ${meta.priorTouchSummary}`);
  if (donor.readiness?.label && donor.readiness?.reason)
    out.push(`Stewardship signal: ${donor.readiness.label} (${donor.readiness.reason})`);
  if (donor.latestUnthankedDonationId != null)
    out.push(`Open thank-you gift record: ${String(donor.latestUnthankedDonationId)}`);
  return out;
}

export function buildGroundedStewardshipFallback(
  donor: DonorGroundedRecord,
  kind: StewardshipNoteKind,
  context?: DonorRelationshipContext,
): string {
  if (!donorHasRecordedGiving(donor)) return '';
  const first = firstNameOf(donor);
  const meta = resolveMeta(donor, context);
  const gifts = Math.max(0, Number(donor.giftCount ?? 0));
  const total = Math.max(0, Number(donor.totalGiven ?? 0));
  const last = fmtDate(donor.lastGift);
  const camp = meta.campaigns.length > 0 ? ` to ${joinNatural(meta.campaigns)}` : '';
  const prog =
    meta.programNames.length > 0
      ? ` ${meta.orgName ? `At ${meta.orgName}, your` : 'Your'} support directly sustains ${joinNatural(meta.programNames)} for the neighbors we serve.`
      : '';
  const touch = meta.priorTouchSummary
    ? ` ${meta.senderName ? 'I' : 'We'} also appreciated ${meta.priorTouchSummary}.`
    : '';

  if (kind === 'welcome') {
    const gift =
      total > 0
        ? `your first gift of ${fmtUsd(total)}${camp}${last ? ` on ${last}` : ''}`
        : `your first gift${camp}${last ? ` on ${last}` : ''}`;
    const comm = meta.orgName
      ? `welcome to our community at ${meta.orgName}`
      : 'welcome to our community';
    const ask = `${meta.senderName ? 'I' : 'We'} wanted to say thank you personally with no ask attached.`;
    const mid = prog
      ? `${prog} ${ask}`
      : ` Your support goes directly toward the work on our shared mission, and ${meta.senderName ? 'I' : 'we'} wanted to say thank you personally with no ask attached.`;
    return `Dear ${first},\n\nThank you so much for ${gift}, and ${comm}.${mid}${touch}\n\n${signOffBlock('With gratitude,', meta)}`;
  }
  if (kind === 'check_in') {
    const hist =
      gifts > 1 && total > 0
        ? `your ${gifts} gifts totaling ${fmtUsd(total)}${camp}`
        : total > 0
          ? `your past support of ${fmtUsd(total)}${camp}`
          : `your past support${camp}`;
    const p = meta.senderName ? 'I' : 'We';
    return `Dear ${first},\n\n${p === 'I' ? 'I was' : 'We were'} thinking of you today and wanted to share a warm thank-you for ${hist}${meta.orgName ? ` with ${meta.orgName}` : ''}.${prog} There is no ask in this note. ${p} simply wanted to reconnect${last ? ` since ${last}` : ''} and let you know how grateful we are to have you in our corner.${touch}\n\n${signOffBlock('Warmly,', meta)}`;
  }
  const rec =
    gifts > 1 && total > 0
      ? `your recent gift${camp}${last ? ` on ${last}` : ''}, bringing your recorded support${meta.orgName ? ` for ${meta.orgName}` : ''} to ${fmtUsd(total)} across ${gifts} gifts`
      : total > 0
        ? `your generous gift of ${fmtUsd(total)}${camp}${last ? ` on ${last}` : ''}`
        : `your recent gift${camp}${last ? ` on ${last}` : ''}`;
  const core =
    prog ||
    ` Your generosity keeps this work steady for the community we serve${meta.orgName ? ` at ${meta.orgName}` : ''}, and we are deeply grateful for your trust.`;
  return `Dear ${first},\n\nThank you wholeheartedly for ${rec}.${core}${touch}\n\n${signOffBlock('With gratitude,', meta)}`;
}

export function buildGroundedBriefFallback(donor: DonorGroundedRecord): string {
  if (!donorHasRecordedGiving(donor)) return '';
  const name = displayNameOf(donor);
  const gifts = Math.max(0, Number(donor.giftCount ?? 0));
  const total = Math.max(0, Number(donor.totalGiven ?? 0));
  const avg = gifts > 1 && total > 0 ? Math.round(total / gifts) : 0;
  const last = fmtDate(donor.lastGift);
  const first = fmtDate(donor.firstGift);
  const parts = [
    gifts > 0 && `${gifts} recorded ${gifts === 1 ? 'gift' : 'gifts'}`,
    total > 0 && `${fmtUsd(total)} lifetime total`,
    avg > 0 && `${fmtUsd(avg)} average gift`,
    last && `last gift ${last}`,
    first && first !== last && `first gift ${first}`,
  ].filter(Boolean);
  const why =
    donor.readiness?.label && donor.readiness?.reason
      ? `Why now: ${donor.readiness.label} (${donor.readiness.reason}).`
      : 'Why now: Consistent recorded support warrants a personal conversation.';
  return `Pre-call brief for ${name}\nGiving summary: ${parts.join(' · ') || 'Recorded donor history on file'}.\n${why}\n\nSuggested conversation plan:\n1. Lead with direct gratitude for their recorded support (${total > 0 ? fmtUsd(total) : 'recent giving'}) before discussing future plans.\n2. Ask what first connected them to the mission and which outcomes matter most to them this year.\n3. Invite a short update call or visit, keeping every figure grounded strictly in recorded giving rather than assumed capacity.`;
}

export function buildDonorStewardshipPrompt(
  donor: DonorGroundedRecord,
  kind: StewardshipNoteKind,
  context?: DonorRelationshipContext,
): string {
  const name = (donor.name || '').trim();
  const email = (donor.email || '').trim();
  const meta = resolveMeta(donor, context);
  const gifts = Math.max(0, Number(donor.giftCount ?? 0));
  const total = Math.max(0, Number(donor.totalGiven ?? 0));
  const who = email ? `${name || 'this donor'} (${email})` : name || 'this donor';
  const sender = [meta.senderName, meta.senderTitle, meta.orgName].filter(Boolean).join(', ');
  const facts = [
    (gifts > 0 || total > 0) && `recorded giving: ${gifts} gift(s) totaling ${fmtUsd(total)}`,
    meta.campaigns.length > 0 && `campaigns: ${meta.campaigns.join(', ')}`,
    meta.programNames.length > 0 && `programs: ${meta.programNames.join(', ')}`,
    meta.priorTouchSummary && `prior touch: ${meta.priorTouchSummary}`,
  ].filter(Boolean);
  return `Draft a short, warm 1:1 ${KIND_PHRASE[kind]} to ${who}${sender ? ` from ${sender}` : ''}.${facts.length > 0 ? ` Ground the note in ${facts.join('; ')}.` : ''} Sign with real sender details only and never use fill-in brackets or generic placeholders.`;
}

export function buildDonorBriefPrompt(donor: DonorGroundedRecord): string {
  const name = displayNameOf(donor);
  const email = (donor.email || '').trim();
  const who = email && email !== name ? `${name} (${email})` : name;
  return `Generate a concise pre-call donor brief for ${who} grounded strictly in their ${Math.max(0, Number(donor.giftCount ?? 0))} recorded gifts totaling ${fmtUsd(Math.max(0, Number(donor.totalGiven ?? 0)))}. Include a giving summary and 2-3 relationship-building talking points. Do not speculate about wealth or unrecorded capacity.`;
}

export function buildDonorLiveDraftPayload(
  params: DonorRelationshipContext & {
    donor: DonorGroundedRecord;
    mode?: DonorDraftMode;
    stewardshipKind: StewardshipNoteKind;
    subject?: string;
    initialBody?: string;
    autoStream?: boolean;
  },
): SidePortalLiveDraftPayload {
  const { donor, mode = 'note', stewardshipKind, subject, initialBody, autoStream = true } = params;
  const ctx: DonorRelationshipContext = params;
  const donorName = displayNameOf(donor);
  const donorEmail = typeof donor.email === 'string' ? donor.email.trim() : '';
  const donorId = donor.id != null ? String(donor.id) : null;
  const isBrief = mode === 'brief';
  const donationId =
    !isBrief && stewardshipKind === 'thank_you' && donor.latestUnthankedDonationId != null
      ? String(donor.latestUnthankedDonationId)
      : null;
  const org = (params.orgName ?? donor.orgName ?? '').trim();
  const baseSubj = STEWARDSHIP_SUBJECT_BY_KIND[stewardshipKind];
  const defaultSubj = isBrief
    ? `Call brief: ${donorName}`
    : org
      ? `${baseSubj} from ${org}`
      : baseSubj;
  const slug = donorId || donorEmail || donorName.toLowerCase().replace(/\s+/g, '-');
  return {
    id: `donor-${mode}-${slug}-${isBrief ? 'brief' : stewardshipKind}`,
    kind: isBrief ? 'donor_brief' : 'stewardship_note',
    title: isBrief ? `Call brief · ${donorName}` : `${baseSubj} · ${donorName}`,
    donorName,
    donorEmail,
    donorId,
    donationId,
    ...(!isBrief ? { stewardshipKind } : {}),
    subject: (subject || '').trim() || defaultSubj,
    ...(initialBody !== undefined ? { initialBody } : {}),
    fallbackBody: isBrief
      ? buildGroundedBriefFallback(donor)
      : buildGroundedStewardshipFallback(donor, stewardshipKind, ctx),
    prompt: isBrief
      ? buildDonorBriefPrompt(donor)
      : buildDonorStewardshipPrompt(donor, stewardshipKind, ctx),
    citations: buildDonorCitations(donor, ctx),
    autoStream,
  };
}

export function pushDraftToSidePortal(
  liveDraft: SidePortalLiveDraftPayload,
  options?: { openPortal?: boolean; closeModal?: boolean },
): void {
  if (typeof window === 'undefined') return;
  if (options?.closeModal) window.dispatchEvent(new CustomEvent(CLOSE_DONOR_CARD_POPUP_EVENT));
  const openPortal = options?.openPortal !== false;
  const detail: OpenSidePortalLiveDraftDetail = {
    action: openPortal ? 'open' : undefined,
    tab: 'live_draft',
    backgroundOnly: !openPortal,
    liveDraft,
  };
  window.dispatchEvent(new CustomEvent(OPEN_SIDE_PORTAL_EVENT, { detail }));
}
