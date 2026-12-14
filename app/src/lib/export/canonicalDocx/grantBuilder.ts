import type { PacketPreviewSection } from '@lib/export/packetPdfBuilder';
import {
  letterheadFrom,
  type Letterhead,
  type LetterheadSource,
} from '@lib/export/reportStandards';
import type {
  CanonicalDocxAttachment,
  CanonicalDocxBlock,
  CanonicalDocxDocument,
  CanonicalDocxIssuer,
} from './types';

export interface GrantApplicationCanonicalInput {
  title: string;
  organizationName?: string;
  nonprofit?: LetterheadSource | null;
  questionAnswers?: unknown;
  nofoParsedQuestions?: unknown;
  documentChecklist?: unknown;
  attested?: boolean;
  zeroFingerprint?: boolean;
  preparedDate?: string;
}

interface NormalizedAnswerEntry {
  id: string;
  heading: string;
  section: string | null;
  content: string;
}

export function issuerFromLetterhead(letterhead: Letterhead): CanonicalDocxIssuer {
  return {
    displayName: letterhead.displayName,
    legalName: letterhead.standards.legalName || null,
    ein: letterhead.ein,
    addressLine: letterhead.addressLine,
    phone: letterhead.phone,
    website: letterhead.website,
    logoUrl: letterhead.logoUrl,
    accentHex: letterhead.themeColor,
  };
}

export function narrativeParagraphs(text: string): CanonicalDocxBlock[] {
  return text
    .split(/\n\s*\n/)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0)
    .map((chunk) => ({
      kind: 'paragraph' as const,
      align: 'left' as const,
      indentLevel: 0,
      runs: [{ text: chunk }],
    }));
}

function extractQuestions(answersRaw: unknown, nofoRaw: unknown): NormalizedAnswerEntry[] {
  const answerMap = new Map<string, string>();
  if (answersRaw && typeof answersRaw === 'object' && !Array.isArray(answersRaw)) {
    for (const [key, val] of Object.entries(answersRaw as Record<string, unknown>)) {
      if (typeof val === 'string') answerMap.set(key, val.trim());
      else if (val && typeof val === 'object' && 'content' in val) {
        const content = (val as { content?: unknown }).content;
        answerMap.set(key, typeof content === 'string' ? content.trim() : '');
      }
    }
  }

  const out: NormalizedAnswerEntry[] = [];
  const seen = new Set<string>();
  if (Array.isArray(nofoRaw)) {
    nofoRaw.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const rec = item as Record<string, unknown>;
      const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `q-${idx + 1}`;
      const heading =
        (typeof rec.question === 'string' && rec.question.trim()) ||
        (typeof rec.text === 'string' && rec.text.trim()) ||
        id;
      const section =
        typeof rec.section === 'string' && rec.section.trim() ? rec.section.trim() : null;
      seen.add(id);
      out.push({ id, heading, section, content: answerMap.get(id) ?? '' });
    });
  }
  for (const [id, content] of answerMap.entries()) {
    if (!seen.has(id)) out.push({ id, heading: id, section: null, content });
  }
  return out;
}

function extractAttachments(raw: unknown): CanonicalDocxAttachment[] {
  if (!Array.isArray(raw)) return [];
  const items: CanonicalDocxAttachment[] = [];
  raw.forEach((entry, idx) => {
    if (typeof entry === 'string' && entry.trim()) {
      items.push({ id: `att-${idx}`, label: entry.trim(), required: true, status: 'pending' });
      return;
    }
    if (!entry || typeof entry !== 'object') return;
    const rec = entry as Record<string, unknown>;
    const label =
      (typeof rec.document_name === 'string' && rec.document_name.trim()) ||
      (typeof rec.name === 'string' && rec.name.trim()) ||
      '';
    if (!label) return;
    const status =
      typeof rec.status === 'string' && rec.status.trim() ? rec.status.trim() : 'pending';
    items.push({ id: `att-${idx}`, label, required: rec.required !== false, status });
  });
  return items;
}

export function buildGrantApplicationCanonicalDocument(input: GrantApplicationCanonicalInput): {
  document: CanonicalDocxDocument;
  letterhead: Letterhead;
  previewSections: PacketPreviewSection[];
  blockedLabels: string[];
} {
  const zeroFingerprint = input.zeroFingerprint ?? true;
  const safeTitle = input.title.trim() || 'Grant application';
  const letterhead = letterheadFrom(
    input.nonprofit
      ? { name: input.organizationName || 'Organization', ...input.nonprofit }
      : { name: input.organizationName || 'Organization' },
  );
  const preparedDate = input.preparedDate ?? new Date().toISOString().slice(0, 10);
  const entries = extractQuestions(input.questionAnswers, input.nofoParsedQuestions);
  const attachments = extractAttachments(input.documentChecklist);
  const blockedLabels: string[] = [];
  const unrecordedFields: string[] = [];
  const previewSections: PacketPreviewSection[] = [];

  const blocks: CanonicalDocxBlock[] = [
    {
      kind: 'cover',
      title: safeTitle,
      subtitle: 'Grant Application Narrative',
      preparedFor: safeTitle,
      preparedDate,
    },
  ];

  if (entries.length === 0) {
    blocks.push({ kind: 'paragraph', runs: [{ text: 'No answers yet.', italic: true }] });
    previewSections.push({
      id: 'narrative-empty',
      heading: 'Application Narrative',
      emptyNote: 'No answers recorded yet.',
    });
  } else {
    for (const entry of entries) {
      blocks.push({
        kind: 'section_heading',
        id: entry.id,
        level: 2,
        title: entry.heading,
        keepWithNext: true,
      });
      if (entry.content.length > 0) {
        blocks.push(...narrativeParagraphs(entry.content));
        previewSections.push({ id: entry.id, heading: entry.heading, body: entry.content });
      } else {
        blockedLabels.push(entry.heading);
        unrecordedFields.push(entry.heading);
        blocks.push({ kind: 'paragraph', runs: [{ text: 'Not recorded.', italic: true }] });
        previewSections.push({ id: entry.id, heading: entry.heading, emptyNote: 'Not recorded' });
      }
    }
  }

  for (const att of attachments) {
    const complete = /^(uploaded|ready|complete|attached|verified)$/i.test(att.status);
    if (att.required && !complete) blockedLabels.push(`Attachment: ${att.label}`);
  }

  const document: CanonicalDocxDocument = {
    schemaVersion: 1,
    archetype: 'full_grant_proposal',
    issuer: issuerFromLetterhead(letterhead),
    recipient: { organizationName: safeTitle },
    meta: {
      title: safeTitle,
      subtitle: 'Grant Application Narrative',
      preparedDate,
      periodLabel: null,
      zeroFingerprint,
      includeVerificationSeal: !zeroFingerprint,
      draftWatermark: !input.attested && letterhead.standards.footer.draftWatermark,
    },
    blocks,
    attachments,
    workspaceDiagnostics: { blockedLabels, unrecordedFields, warnings: [] },
  };

  return { document, letterhead, previewSections, blockedLabels };
}
