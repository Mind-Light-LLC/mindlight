/**
 * Pure derivations for the Workspace Side Portal: URL vs search resolution in
 * the Antigravity-style Omni bar, entity-clean display titles (with zero em
 * dashes), artifact extraction across conversations, and Phil run log traces.
 */
import type {
  SidePortalArtifactItem,
  SidePortalLiveDraftPayload,
  SidePortalRunLogEntry,
  SidePortalSetupKind,
} from './sidePortalTypes';
import {
  extractVerifiedWorkspaceDonors,
  selectSetupTargetDonors,
  type SidePortalWorkspaceSetupContext,
  type VerifiedSetupDonor,
} from './sidePortalSetupCatalog';
export * from './sidePortalSetupCatalog';

type DirectedSetupMailerBatch = {
  subject: string;
  audienceLabel: string;
  messages: Array<{ to: string; name: string; subject: string; body: string }>;
};

const asObj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

function composeSetupDonorBody(
  d: VerifiedSetupDonor,
  ctx?: SidePortalWorkspaceSetupContext,
): string {
  const org = (ctx?.orgName ?? '').trim() || 'our organization';
  const signer = (ctx?.signerName ?? '').trim();
  const role = (ctx?.signerRole ?? '').trim() || 'Executive Director';
  const usd = `$${Math.round(d.totalGiven).toLocaleString('en-US')}`;
  const gift =
    d.giftCount > 1 && d.totalGiven > 0
      ? `your ${d.giftCount} gifts totaling ${usd}`
      : d.totalGiven > 0
        ? `your generous gift of ${usd}`
        : 'your generous support';
  return `Dear ${d.firstName},\n\nThank you so much for ${gift}${d.campaigns[0] ? ` toward ${d.campaigns[0]}` : ''} in support of ${org}. Every dollar is tracked on our verified record and goes directly to active community programs, with no ask attached to this note.\n\nWith gratitude,\n${signer ? `${signer}\n${role}, ${org}` : `${role}, ${org}`}`;
}

export function buildDirectedSetupDonorMessages(
  segmentRaw: string | undefined,
  customTitle: string,
  ctx?: SidePortalWorkspaceSetupContext,
): DirectedSetupMailerBatch {
  const targets = selectSetupTargetDonors(
    segmentRaw,
    extractVerifiedWorkspaceDonors(ctx?.donations),
  );
  const org = (ctx?.orgName ?? '').trim();
  const audienceLabel = (segmentRaw ?? '').trim() || 'Verified Donors';
  const subject =
    customTitle.trim() || (org ? `Thank you from ${org}` : `${audienceLabel} Stewardship Update`);
  return {
    subject,
    audienceLabel,
    messages: targets.map((d) => ({
      to: d.email,
      name: d.name,
      subject,
      body: composeSetupDonorBody(d, ctx),
    })),
  };
}

export function buildDirectedSetupDonorDraft(
  segmentRaw: string | undefined,
  customTitle: string,
  citations: string[],
  ctx?: SidePortalWorkspaceSetupContext,
): SidePortalLiveDraftPayload {
  const batch = buildDirectedSetupDonorMessages(segmentRaw, customTitle, ctx);
  const lead = batch.messages[0];
  const org = (ctx?.orgName ?? '').trim() || 'our organization';
  const signer = [ctx?.signerName?.trim(), ctx?.signerRole?.trim(), ctx?.orgName?.trim()]
    .filter(Boolean)
    .join(', ');
  const fallbackBody =
    lead?.body ??
    `Thank you for standing with ${org}. Your recorded support keeps active programs running with verified accountability.${signer ? `\n\nWith gratitude,\n${signer}` : ''}`;
  const who = lead ? `${lead.name} (${lead.to})` : batch.audienceLabel;
  const recipients = batch.messages.map((m) => ({ name: m.name, email: m.to }));
  return {
    id: `setup-donor-${batch.audienceLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    kind: batch.messages.length > 1 ? 'segment_mailer' : 'stewardship_note',
    title: batch.subject,
    ...(lead ? { donorName: lead.name, donorEmail: lead.to } : {}),
    ...(recipients.length > 0 ? { recipients } : {}),
    audienceLabel: batch.audienceLabel,
    subject: batch.subject,
    initialBody: lead?.body,
    fallbackBody,
    prompt: `Draft a warm, 1:1 donor stewardship email to ${who}${signer ? ` from ${signer}` : ''} grounded strictly in verified giving records and active program outcomes, with zero fill-in placeholders.`,
    citations,
    autoStream: !lead,
    domainLabel: 'Donors',
    accentHex: '#db2777',
    artifactKind: 'stewardship-note',
  };
}

const DOMAIN_LIKE_RE = /^([a-z0-9-]+\.)+[a-z]{2,}(?:[/:?#].*)?$/i;

export function cleanPortalDisplayTitle(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/&ndash;|&mdash;|&#8211;|&#8212;|[\u2013\u2014]/gi, '-')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSidePortalOmniInput(
  raw: string,
): { kind: 'url'; url: string } | { kind: 'search'; query: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'search', query: '' };
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : !trimmed.includes(' ') && !trimmed.includes(':') && DOMAIN_LIKE_RE.test(trimmed)
      ? `https://${trimmed}`
      : '';
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:')
        return { kind: 'url', url: parsed.toString() };
    } catch {
      return { kind: 'search', query: trimmed };
    }
  }
  return { kind: 'search', query: trimmed };
}

const SLOTS = [
  'goalDraft|Goal|#15803d|Workspace Goal Draft|goal',
  'eventDraft|Event|#0284c7|Sample Event Draft|event',
  'campaignDraft|Campaign|#2563eb|Campaign Draft|campaign',
  'programDraft|Program|#0f766e|Program Draft|program',
  'programArtifactDraft|Document|#0f766e|Program Document|program',
  'communicationBundle|Donor Email|#e11d48|Communication Draft|donor_email',
  'approvalPacket|Review|#b88917|Approval Packet|grant',
  'taskPlan|Plan|#7e22ce|Task Plan|',
  'memoryDocument|Document|#b88917|Memory Document|',
] as const;

const readCitations = (msg: Record<string, unknown>): string[] =>
  (Array.isArray(msg.citations) ? msg.citations : [])
    .map((c) =>
      cleanPortalDisplayTitle(
        typeof c === 'string'
          ? c
          : String(asObj(c)?.label ?? asObj(c)?.title ?? asObj(c)?.source ?? ''),
      ),
    )
    .filter(Boolean);

const readTitle = (val: Record<string, unknown>, fb: string): string => {
  const c = val.title ?? val.name ?? val.subject ?? val.headline;
  return (typeof c === 'string' && cleanPortalDisplayTitle(c)) || fb;
};

export function extractSidePortalArtifacts(
  conversations: readonly unknown[],
): SidePortalArtifactItem[] {
  const items: SidePortalArtifactItem[] = [];
  for (const convRaw of conversations ?? []) {
    const conv = asObj(convRaw);
    if (!conv) continue;
    const convId = String(conv.id ?? 'conv');
    const convTitle = cleanPortalDisplayTitle(String(conv.title ?? 'Phil Thread')) || 'Phil Thread';
    const timestamp = typeof conv.updatedAt === 'string' ? conv.updatedAt : null;
    const messages = Array.isArray(conv.messages) ? conv.messages : [];

    for (let mIdx = messages.length - 1; mIdx >= 0; mIdx -= 1) {
      const msg = asObj(messages[mIdx]);
      if (!msg || msg.role !== 'assistant') continue;
      const msgId = String(msg.id ?? `${convId}-m${mIdx}`);
      const citations = readCitations(msg);
      const base = { conversationId: convId, conversationTitle: convTitle, timestamp, citations };

      for (const row of SLOTS) {
        const [key, domainLabel, accentHex, fb, sk] = row.split('|');
        const obj = asObj(msg[key]);
        if (obj)
          items.push({
            ...base,
            id: `${msgId}:${key}`,
            title: readTitle(obj, fb),
            subtitle: `${domainLabel} · ${convTitle}`,
            domainLabel,
            accentHex,
            setupKind: (sk || undefined) as SidePortalSetupKind | undefined,
            externalUrl: typeof obj.url === 'string' ? obj.url : null,
          });
      }

      const da = asObj(msg.draftAction);
      const dk = String(da?.kind ?? '');
      if (da && (dk === 'stewardship_draft' || dk === 'donor_brief')) {
        const isBrief = dk === 'donor_brief';
        const domainLabel = isBrief ? 'Donor Brief' : 'Donor Note';
        const dName =
          typeof da.donorName === 'string' && da.donorName.trim()
            ? `${domainLabel}: ${cleanPortalDisplayTitle(da.donorName)}`
            : isBrief
              ? 'Donor Brief'
              : 'Stewardship Note Draft';
        items.push({
          ...base,
          id: `${msgId}:draftAction:${dk}`,
          title: readTitle(da, dName),
          subtitle: `${domainLabel} · ${convTitle}`,
          domainLabel,
          accentHex: '#e11d48',
          setupKind: 'donor_email',
          externalUrl: typeof da.url === 'string' ? da.url : null,
        });
      }

      (Array.isArray(msg.cards) ? msg.cards : []).forEach((cRaw, cIdx) => {
        const card = asObj(cRaw);
        if (!card) return;
        const sub = typeof card.subtitle === 'string' ? cleanPortalDisplayTitle(card.subtitle) : '';
        const isGrant = String(card.kind ?? '').includes('grant');
        items.push({
          ...base,
          id: `${msgId}:card:${String(card.id ?? cIdx)}`,
          title: readTitle(card, `Response Item ${cIdx + 1}`),
          subtitle: sub || convTitle,
          domainLabel: isGrant ? 'Grants' : 'Response',
          accentHex: isGrant ? '#7e22ce' : '#b88917',
          setupKind: isGrant ? 'grant' : undefined,
          externalUrl: typeof card.url === 'string' ? card.url : null,
        });
      });
    }
  }
  return items;
}

export function liveDraftToArtifactItem(
  draft: SidePortalLiveDraftPayload,
  timestamp: string | null = null,
): SidePortalArtifactItem {
  const domainLabel = cleanPortalDisplayTitle(draft.domainLabel ?? 'Donors') || 'Donors';
  const kindLabel = draft.eyebrowLabel
    ? cleanPortalDisplayTitle(draft.eyebrowLabel)
    : draft.kind === 'donor_brief'
      ? 'Donor Brief'
      : draft.kind === 'segment_mailer'
        ? 'Donor Mailer'
        : 'Donor Note';
  const target =
    draft.kind === 'segment_mailer'
      ? draft.audienceLabel || `${draft.recipients?.length ?? 0} recipients`
      : draft.donorName || draft.donorEmail || 'Live Stage';
  return {
    id: `live-draft:${draft.id}`,
    liveDraftId: draft.id,
    orgArtifactId: draft.orgArtifactId,
    conversationId: 'live-portal',
    conversationTitle: 'Side Portal Live Stage',
    title: cleanPortalDisplayTitle(draft.title) || 'Phil Draft',
    subtitle: `${kindLabel || domainLabel} · ${cleanPortalDisplayTitle(target) || 'Live Stage'}`,
    domainLabel,
    accentHex: draft.accentHex ?? '#db2777',
    timestamp,
    citations: draft.citations.map((c) => cleanPortalDisplayTitle(c)).filter(Boolean),
    setupKind: domainLabel === 'Donors' ? 'donor_email' : undefined,
    externalUrl: null,
  };
}

export function extractSidePortalRunLogs(
  conversations: readonly unknown[],
): SidePortalRunLogEntry[] {
  const logs: SidePortalRunLogEntry[] = [];
  for (const convRaw of conversations ?? []) {
    const conv = asObj(convRaw);
    if (!conv) continue;
    const conversationTitle =
      cleanPortalDisplayTitle(String(conv.title ?? 'Phil Thread')) || 'Phil Thread';
    const timestamp = typeof conv.updatedAt === 'string' ? conv.updatedAt : null;
    const messages = Array.isArray(conv.messages) ? conv.messages : [];
    for (let mIdx = messages.length - 1; mIdx >= 0; mIdx -= 1) {
      const msg = asObj(messages[mIdx]);
      if (!msg || msg.role !== 'assistant') continue;
      const steps = (Array.isArray(msg.steps) ? msg.steps : [])
        .map((s) =>
          typeof s === 'string'
            ? cleanPortalDisplayTitle(s)
            : cleanPortalDisplayTitle(String(asObj(s)?.label ?? '')),
        )
        .filter(Boolean);
      const citations = readCitations(msg);
      if (steps.length === 0 && citations.length === 0) continue;
      const summary =
        cleanPortalDisplayTitle(String(msg.content ?? '')).slice(0, 110) ||
        'Completed turn verification.';
      logs.push({
        id: String(msg.id ?? `${String(conv.id ?? 'conv')}-run-${mIdx}`),
        conversationTitle,
        timestamp,
        summary,
        steps,
        citationCount: citations.length,
      });
    }
  }
  return logs;
}
