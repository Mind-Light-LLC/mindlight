/**
 * ProseMirror JSON document serializer, parser, and 32-bit FNV-1a citation seal
 * verifier for Workspace Side Portal drafts stored in `public.org_artifacts`.
 * Never sets `attrs.reporting` and never uses `'nonprofit_report'` as `kind`.
 * No em dashes.
 */
import type { OrgArtifact, OrgArtifactLifecycle, OrgArtifactSummary } from '@api';
import { cleanPortalDisplayTitle } from './sidePortalModel';
import type {
  SidePortalArtifactItem,
  SidePortalArtifactLifecycle,
  SidePortalCitationSeal,
  SidePortalLiveDraftPayload,
  SidePortalLiveDraftRecipient,
} from './sidePortalTypes';

export interface LiveDraftDocCurrentFields {
  body?: string;
  subject?: string;
  to?: string;
  citations?: readonly string[];
  mode?: SidePortalLiveDraftPayload['kind'];
  sealedBodyHash?: string;
}

export interface ParsedSidePortalOrgArtifact extends SidePortalLiveDraftPayload {
  orgArtifactId: string;
  version: number;
  lifecycleState: SidePortalArtifactLifecycle;
  citationSeal: SidePortalCitationSeal;
}

const DOMAIN_BY_KIND: Readonly<Record<string, [string, string, string]>> = {
  'stewardship-note': ['Donors', '#db2777', 'Donor Stewardship Note'],
  'donor-brief': ['Donors', '#db2777', 'Pre-Call Donor Brief'],
  'board-memo': ['Finances', '#15803d', 'Finances Memo'],
  'funder-report': ['Finances', '#15803d', 'Funder Report'],
  'compliance-packet': ['Finances', '#15803d', 'Compliance Packet'],
  'grant-section': ['Grants', '#7e22ce', 'Grant Section'],
  'program-story': ['Programs', '#0f766e', 'Program Report'],
  'campaign-case': ['Campaigns', '#2563eb', 'Campaign Case'],
  'event-collateral': ['Events', '#0284c7', 'Event Brief'],
  'team-note': ['Workspace', '#b88917', 'Team Note'],
};

export function hashCitedText(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function sanitizePortalArtifactKind(
  rawKind: string | null | undefined,
  fallbackDraftKind: SidePortalLiveDraftPayload['kind'] = 'stewardship_note',
): string {
  const defaultKind =
    fallbackDraftKind === 'donor_brief'
      ? 'donor-brief'
      : fallbackDraftKind === 'segment_mailer'
        ? 'campaign-case'
        : 'stewardship-note';
  const trimmed = typeof rawKind === 'string' ? rawKind.trim().toLowerCase() : '';
  if (!trimmed) return defaultKind;
  return trimmed === 'nonprofit_report' ? 'funder-report' : trimmed;
}

export function computeCitationSeal(
  currentBody: string,
  citations: readonly string[],
  sealedBodyHash?: string | null,
): SidePortalCitationSeal {
  const hasCitations = citations.some((c) => c.trim().length > 0);
  if (!hasCitations) return 'uncited';
  if (!sealedBodyHash) return currentBody.trim().length > 0 ? 'verified' : 'uncited';
  return hashCitedText(currentBody) === sealedBodyHash ? 'verified' : 'edited_after_citation';
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function normalizeLifecycle(
  raw: OrgArtifactLifecycle | string | undefined,
): SidePortalArtifactLifecycle {
  return raw === 'in_review' || raw === 'approved' || raw === 'published' ? raw : 'draft';
}

export function serializeLiveDraftToOrgDoc(
  draft: SidePortalLiveDraftPayload,
  currentFields: LiveDraftDocCurrentFields = {},
): Record<string, unknown> {
  const effectiveKind = currentFields.mode ?? draft.kind;
  const body =
    typeof currentFields.body === 'string'
      ? currentFields.body
      : typeof draft.initialBody === 'string' && draft.initialBody.length > 0
        ? draft.initialBody
        : draft.fallbackBody;
  const citations = (currentFields.citations ?? draft.citations)
    .map((c) => cleanPortalDisplayTitle(c))
    .filter(Boolean);
  const sealedBodyHash =
    currentFields.sealedBodyHash ?? draft.sealedBodyHash ?? hashCitedText(body);

  return {
    type: 'doc',
    attrs: {
      portalDraft: {
        id: draft.id,
        kind: effectiveKind,
        title: draft.title,
        donorName: draft.donorName ?? null,
        donorEmail: currentFields.to ?? draft.donorEmail ?? null,
        donorId: draft.donorId ?? null,
        donationId: draft.donationId ?? null,
        stewardshipKind: draft.stewardshipKind ?? null,
        recipients: draft.recipients ? [...draft.recipients] : [],
        audienceLabel: draft.audienceLabel ?? null,
        subject: currentFields.subject ?? draft.subject,
        fallbackBody: draft.fallbackBody,
        prompt: draft.prompt,
        citations,
        domainLabel: draft.domainLabel ?? 'Donors',
        accentHex: draft.accentHex ?? '#db2777',
        eyebrowLabel: draft.eyebrowLabel ?? null,
        bodyLabel: draft.bodyLabel ?? null,
        artifactKind: sanitizePortalArtifactKind(draft.artifactKind, effectiveKind),
        sealedBodyHash,
      },
    },
    content: [
      {
        type: 'paragraph',
        content: body
          ? [
              {
                type: 'text',
                text: body,
                marks: citations.map((ref) => ({
                  type: 'citation',
                  attrs: { ref, h: sealedBodyHash },
                })),
              },
            ]
          : [],
      },
    ],
  };
}

function readRecipients(raw: unknown): SidePortalLiveDraftRecipient[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .map((item) => asRecord(item))
    .filter((r): r is Record<string, unknown> =>
      Boolean(r && typeof r.name === 'string' && typeof r.email === 'string'),
    )
    .map((r) => ({
      name: r.name as string,
      email: r.email as string,
      ...(typeof r.donorId === 'string' ? { donorId: r.donorId } : {}),
    }));
  return list.length > 0 ? list : undefined;
}

export function parseOrgArtifactToLiveDraft(artifact: OrgArtifact): ParsedSidePortalOrgArtifact {
  const doc = asRecord(artifact.doc) ?? { type: 'doc', content: [] };
  const meta = asRecord(asRecord(doc.attrs)?.portalDraft);
  const paragraphs: string[] = [];
  const markRefs: string[] = [];
  const markHashes: string[] = [];

  for (const blockRaw of Array.isArray(doc.content) ? doc.content : []) {
    const inlineNodes = Array.isArray(asRecord(blockRaw)?.content)
      ? (asRecord(blockRaw)!.content as unknown[])
      : [];
    let paraText = '';
    for (const inlineRaw of inlineNodes) {
      const inline = asRecord(inlineRaw);
      if (typeof inline?.text === 'string') paraText += inline.text;
      for (const markRaw of Array.isArray(inline?.marks) ? inline.marks : []) {
        const mark = asRecord(markRaw);
        const mAttrs = mark?.type === 'citation' ? asRecord(mark.attrs) : null;
        if (typeof mAttrs?.ref === 'string' && mAttrs.ref.trim()) markRefs.push(mAttrs.ref.trim());
        if (typeof mAttrs?.h === 'string' && mAttrs.h.trim()) markHashes.push(mAttrs.h.trim());
      }
    }
    paragraphs.push(paraText);
  }

  const currentBody = paragraphs.join('\n\n');
  const metaCitations = Array.isArray(meta?.citations)
    ? meta.citations.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];
  const citations = Array.from(new Set([...markRefs, ...metaCitations]));
  const storedHash =
    markHashes[0] ?? (typeof meta?.sealedBodyHash === 'string' ? meta.sealedBodyHash : undefined);

  let citationSeal: SidePortalCitationSeal = 'uncited';
  if (markHashes.length > 0) {
    const currentHash = hashCitedText(currentBody);
    citationSeal = markHashes.every((h) => h === currentHash)
      ? 'verified'
      : 'edited_after_citation';
  } else if (citations.length > 0 && storedHash) {
    citationSeal = hashCitedText(currentBody) === storedHash ? 'verified' : 'edited_after_citation';
  }

  const sanitizedKind = sanitizePortalArtifactKind(artifact.kind);
  const tuple = DOMAIN_BY_KIND[sanitizedKind];
  const rawMode = meta?.kind;
  const draftKind: SidePortalLiveDraftPayload['kind'] =
    rawMode === 'donor_brief' || rawMode === 'segment_mailer' || rawMode === 'stewardship_note'
      ? rawMode
      : sanitizedKind === 'stewardship-note'
        ? 'stewardship_note'
        : 'donor_brief';
  const title =
    (typeof meta?.title === 'string' && meta.title.trim()) ||
    cleanPortalDisplayTitle(artifact.title) ||
    'Untitled Draft';
  const sk = meta?.stewardshipKind;
  const recipients = readRecipients(meta?.recipients);

  return {
    id: (typeof meta?.id === 'string' && meta.id.trim()) || `org-${artifact.id}`,
    kind: draftKind,
    title,
    ...(typeof meta?.donorName === 'string' ? { donorName: meta.donorName } : {}),
    ...(typeof meta?.donorEmail === 'string' ? { donorEmail: meta.donorEmail } : {}),
    donorId: typeof meta?.donorId === 'string' ? meta.donorId : null,
    donationId: typeof meta?.donationId === 'string' ? meta.donationId : null,
    ...(sk === 'thank_you' || sk === 'check_in' || sk === 'welcome' ? { stewardshipKind: sk } : {}),
    ...(recipients ? { recipients } : {}),
    ...(typeof meta?.audienceLabel === 'string' ? { audienceLabel: meta.audienceLabel } : {}),
    subject: (typeof meta?.subject === 'string' && meta.subject) || title,
    initialBody: currentBody,
    fallbackBody:
      (typeof meta?.fallbackBody === 'string' && meta.fallbackBody) ||
      currentBody ||
      'Grounded organization draft.',
    prompt:
      (typeof meta?.prompt === 'string' && meta.prompt) ||
      `Revise ${title} using verified organization records.`,
    citations,
    autoStream: false,
    domainLabel:
      (typeof meta?.domainLabel === 'string' && meta.domainLabel) || tuple?.[0] || 'Donors',
    accentHex: (typeof meta?.accentHex === 'string' && meta.accentHex) || tuple?.[1] || '#db2777',
    ...(typeof meta?.eyebrowLabel === 'string'
      ? { eyebrowLabel: meta.eyebrowLabel }
      : tuple?.[2]
        ? { eyebrowLabel: tuple[2] }
        : {}),
    ...(typeof meta?.bodyLabel === 'string' ? { bodyLabel: meta.bodyLabel } : {}),
    artifactKind: sanitizedKind,
    orgArtifactId: artifact.id,
    version: artifact.version >= 1 ? artifact.version : 1,
    lifecycleState: normalizeLifecycle(artifact.lifecycleState),
    ...(storedHash ? { sealedBodyHash: storedHash } : {}),
    citationSeal,
  };
}

export function orgArtifactSummaryToPortalItem(
  summary: OrgArtifactSummary,
): SidePortalArtifactItem {
  const tuple = DOMAIN_BY_KIND[sanitizePortalArtifactKind(summary.kind)] ?? [
    'Workspace',
    '#b88917',
    'Shared Draft',
  ];
  const stateLabel =
    summary.lifecycleState === 'in_review'
      ? 'In review'
      : summary.lifecycleState === 'approved'
        ? 'Approved'
        : summary.lifecycleState === 'published'
          ? 'Published'
          : 'Draft';
  return {
    id: `org-artifact:${summary.id}`,
    orgArtifactId: summary.id,
    conversationId: 'org-artifacts',
    conversationTitle: 'Shared Organization Drafts',
    title: cleanPortalDisplayTitle(summary.title) || 'Untitled Draft',
    subtitle: `${stateLabel} · v${summary.version} · Shared Org Draft`,
    domainLabel: tuple[0],
    accentHex: tuple[1],
    timestamp: summary.updatedAt ?? summary.createdAt,
    citations: [],
    externalUrl: null,
  };
}
