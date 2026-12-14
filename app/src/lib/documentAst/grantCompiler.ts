import { buildAccountingTableFromGrid, type GrantGridTableInput } from './accountingTable';
import {
  isAttachmentBlocking,
  normalizeAttachmentManifest,
  normalizeLooseGrantQuestions,
  paragraphsFromNarrative,
} from './grantInputs';
import type { CanonicalBlock, CanonicalDocument } from './types';

export interface GrantProposalAstInput {
  meta: {
    funder_name: string;
    amount_requested: string;
    deadline: string;
    title: string;
  };
  nonprofit: {
    id?: string;
    name: string;
    ein?: string | null;
    addressLine?: string | null;
    phone?: string | null;
    website?: string | null;
    logoUrl?: string | null;
    accentHex?: string | null;
  };
  selectedTemplate: {
    id: string;
    name: string;
    sections: readonly { id: string; label: string }[];
  };
  content: Record<string, string>;
  date: string;
  dataTables?: Record<string, GrantGridTableInput>;
  attachments?: readonly { name: string; status: string; required: boolean }[];
  amountLabel?: string | null;
  accentHex?: string | null;
  zeroFingerprint?: boolean;
  draftWatermark?: boolean;
  archetype?: 'full_grant_proposal' | 'formal_letter_loi';
}

export interface GrantAnswersAstInput {
  title: string;
  questionAnswers: unknown;
  nofoParsedQuestions?: unknown;
  documentChecklist?: unknown;
  issuerName?: string;
  recipientName?: string | null;
  preparedDate?: string;
  zeroFingerprint?: boolean;
  draftWatermark?: boolean;
  archetype?: 'full_grant_proposal' | 'formal_letter_loi';
}

export type GrantApplicationAstInput = GrantProposalAstInput | GrantAnswersAstInput;

function detectGrantArchetype(label: string): 'full_grant_proposal' | 'formal_letter_loi' {
  return /\bloi\b|letter of inquiry/i.test(label) ? 'formal_letter_loi' : 'full_grant_proposal';
}

function compileProposalShape(input: GrantProposalAstInput): CanonicalDocument {
  const zeroFingerprint = input.zeroFingerprint ?? true;
  const archetype =
    input.archetype ??
    detectGrantArchetype(
      `${input.selectedTemplate.id} ${input.selectedTemplate.name} ${input.meta.title}`,
    );
  const title = input.meta.title?.trim() || 'Grant Proposal';
  const funder = input.meta.funder_name?.trim() || 'Foundation Partner';
  const parsedAmount = parseInt(input.meta.amount_requested || '0', 10);
  const displayAmount =
    input.amountLabel?.trim() ||
    (parsedAmount > 0 ? `$${parsedAmount.toLocaleString('en-US')}` : 'Not recorded');
  const attachments = normalizeAttachmentManifest(input.attachments);
  const blockedLabels: string[] = [];
  const unrecordedFields: string[] = [];
  const warnings: string[] = [];
  const orgName = input.nonprofit.name?.trim() || 'Applicant Organization';

  const blocks: CanonicalBlock[] = [
    archetype === 'formal_letter_loi'
      ? {
          kind: 'letter_salutation',
          dateLine: input.date,
          recipientLines: [funder],
          subjectLine: `Re: ${title}`,
          salutation: `Dear ${funder} Review Committee,`,
        }
      : {
          kind: 'cover',
          eyebrow: `${orgName} · Grant Application Packet`,
          title,
          subtitle: `Prepared for ${funder}`,
          preparedFor: funder,
          preparedDate: input.date,
        },
    {
      kind: 'key_value_grid',
      columns: 2,
      items: [
        { label: 'Applicant Organization', value: orgName },
        { label: 'Funder / Program', value: funder },
        { label: 'Amount Requested', value: displayAmount },
        {
          label: 'Submission Deadline & Date',
          value: `${input.meta.deadline?.trim() || 'Not recorded'} (Prepared ${input.date})`,
        },
      ],
    },
  ];

  input.selectedTemplate.sections.forEach((sec, idx) => {
    blocks.push({
      kind: 'section_heading',
      id: sec.id,
      level: 2,
      numberLabel: String(idx + 1),
      title: sec.label,
      keepWithNext: true,
    });
    const grid = input.dataTables?.[sec.id];
    if (grid) {
      const tableBlock = buildAccountingTableFromGrid(grid, sec.label);
      if (tableBlock) {
        blocks.push(tableBlock);
      } else {
        unrecordedFields.push(sec.label);
        warnings.push(`Table section "${sec.label}" has no configured columns.`);
      }
      return;
    }
    const narrative = (input.content[sec.id] ?? '').trim();
    if (narrative.length > 0) {
      blocks.push(...paragraphsFromNarrative(narrative));
    } else {
      unrecordedFields.push(sec.label);
      blockedLabels.push(sec.label);
    }
  });

  for (const att of attachments) {
    if (isAttachmentBlocking(att)) blockedLabels.push(att.label);
  }

  blocks.push({
    kind: 'signature_certification',
    heading: 'Authorized Organization Certification',
    certificationText:
      'I certify that the information contained in this grant application packet is true, complete, and accurate to the best of my knowledge, and that any awarded funds will be used solely for the purposes described herein.',
    signers: [
      { name: '', title: 'Authorized Representative Signature & Title', dateLabel: 'Date' },
    ],
  });

  return {
    schemaVersion: 1,
    archetype,
    issuer: {
      displayName: orgName,
      ein: input.nonprofit.ein ?? null,
      addressLine: input.nonprofit.addressLine ?? null,
      phone: input.nonprofit.phone ?? null,
      website: input.nonprofit.website ?? null,
      logoUrl: input.nonprofit.logoUrl ?? null,
      accentHex: input.accentHex ?? input.nonprofit.accentHex ?? null,
    },
    recipient: input.meta.funder_name?.trim()
      ? { organizationName: input.meta.funder_name.trim() }
      : null,
    meta: {
      title,
      subtitle: `Prepared for ${funder}`,
      preparedDate: input.date,
      periodLabel: input.meta.deadline?.trim() || null,
      zeroFingerprint,
      includeVerificationSeal: !zeroFingerprint,
      draftWatermark: input.draftWatermark ?? false,
    },
    blocks,
    attachments,
    workspaceDiagnostics: { blockedLabels, unrecordedFields, warnings },
  };
}

/** Compile either a template/grid grant proposal or an Answer Studio application into CanonicalDocument v1. */
export function compileGrantApplicationToAst(input: GrantApplicationAstInput): CanonicalDocument {
  if ('selectedTemplate' in input) return compileProposalShape(input);

  const zeroFingerprint = input.zeroFingerprint ?? true;
  const title = (typeof input.title === 'string' && input.title.trim()) || 'Grant application';
  const archetype = input.archetype ?? detectGrantArchetype(title);
  const preparedDate = input.preparedDate ?? new Date().toISOString().slice(0, 10);
  const rows = normalizeLooseGrantQuestions(input.questionAnswers, input.nofoParsedQuestions);
  const attachments = normalizeAttachmentManifest(input.documentChecklist);
  const blockedLabels: string[] = [];
  const unrecordedFields: string[] = [];
  const warnings: string[] = [];

  const blocks: CanonicalBlock[] = [
    {
      kind: 'cover',
      title,
      subtitle: 'Grant Application Narrative',
      preparedFor: input.recipientName ?? null,
      preparedDate,
    },
  ];

  let activeSection: string | null = null;
  let answeredCount = 0;

  for (const row of rows) {
    if (!row.answered) {
      unrecordedFields.push(row.heading);
      if (row.fromNofo || row.critical) blockedLabels.push(row.heading);
      continue;
    }
    answeredCount += 1;
    if (row.section && row.section !== activeSection) {
      activeSection = row.section;
      blocks.push({ kind: 'section_heading', level: 1, title: row.section, keepWithNext: true });
    }
    blocks.push({
      kind: 'section_heading',
      id: row.id,
      level: 2,
      title: row.heading,
      keepWithNext: true,
    });
    blocks.push(...paragraphsFromNarrative(row.content));
  }

  if (answeredCount === 0) warnings.push('No narrative answers have been recorded yet.');
  for (const att of attachments) {
    if (isAttachmentBlocking(att)) blockedLabels.push(att.label);
  }

  return {
    schemaVersion: 1,
    archetype,
    issuer: { displayName: input.issuerName?.trim() || title },
    recipient: input.recipientName ? { organizationName: input.recipientName } : null,
    meta: {
      title,
      subtitle: 'Grant Application Narrative',
      preparedDate,
      periodLabel: null,
      zeroFingerprint,
      includeVerificationSeal: !zeroFingerprint,
      draftWatermark: input.draftWatermark ?? false,
    },
    blocks,
    attachments,
    workspaceDiagnostics: { blockedLabels, unrecordedFields, warnings },
  };
}
