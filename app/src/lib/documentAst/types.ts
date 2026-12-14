/**
 * CanonicalDocument AST (schemaVersion: 1).
 *
 * Single intermediate representation shared across external correspondence,
 * grant proposals, financial schedules, funder progress reports, board packets,
 * annual impact reports, and tax acknowledgments.
 *
 * Architectural separation: pre-export readiness gaps and missing records live
 * exclusively on `workspaceDiagnostics` for workspace UI gates
 * (`ApprovedSubmissionGate`, `PacketPreviewSheet`), never as red software
 * warning banners inside `blocks` when `meta.zeroFingerprint` is true.
 */

export type CanonicalDocumentArchetype =
  | 'formal_letter_loi'
  | 'full_grant_proposal'
  | 'financial_schedule'
  | 'funder_progress_report'
  | 'board_packet'
  | 'annual_impact_report'
  | 'tax_acknowledgment';

export interface CanonicalIssuer {
  displayName: string;
  legalName?: string | null;
  ein?: string | null;
  addressLine?: string | null;
  phone?: string | null;
  website?: string | null;
  logoUrl?: string | null;
  /** Optional explicit organization accent hex; omitted means clean black ink rules. */
  accentHex?: string | null;
}

export interface CanonicalRecipient {
  organizationName: string;
  contactName?: string | null;
  contactTitle?: string | null;
  addressLine?: string | null;
}

export interface CanonicalDocumentMeta {
  title: string;
  subtitle?: string | null;
  preparedDate: string;
  periodLabel?: string | null;
  zeroFingerprint: boolean;
  includeVerificationSeal: boolean;
  draftWatermark: boolean;
}

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  monospace?: boolean;
  footnoteRef?: string | null;
}

export interface CoverBlock {
  kind: 'cover';
  eyebrow?: string | null;
  title: string;
  subtitle?: string | null;
  preparedFor?: string | null;
  preparedDate?: string | null;
}

export interface LetterSalutationBlock {
  kind: 'letter_salutation';
  dateLine: string;
  recipientLines: string[];
  subjectLine?: string | null;
  salutation: string;
}

export interface SectionHeadingBlock {
  kind: 'section_heading';
  id?: string;
  level: 1 | 2 | 3;
  title: string;
  numberLabel?: string | null;
  keepWithNext: true;
}

export type ParagraphAlign = 'left' | 'right' | 'center' | 'justify';

export interface ParagraphListItem {
  ordered: boolean;
  index?: number;
}

export interface ParagraphBlock {
  kind: 'paragraph';
  runs: InlineRun[];
  align: ParagraphAlign;
  indentLevel: number;
  listItem?: ParagraphListItem | null;
}

export interface KeyValueGridItem {
  label: string;
  value: string;
  note?: string | null;
}

export interface KeyValueGridBlock {
  kind: 'key_value_grid';
  columns?: 1 | 2 | 3;
  items: KeyValueGridItem[];
}

export type AccountingColumnAlign = 'left' | 'right' | 'center';
export type AccountingColumnFormat = 'text' | 'currency_cents' | 'integer' | 'percent';
export type AccountingRowKind = 'data' | 'subtotal' | 'total' | 'section_group';
export type AccountingRuleAbove = 'none' | 'single';
export type AccountingRuleBelow = 'none' | 'single' | 'double';
export type AccountingCellRawValue = string | number | null;

export interface AccountingTableColumn {
  key: string;
  label: string;
  align: AccountingColumnAlign;
  format: AccountingColumnFormat;
  cpaFirstAndTotalCurrencySymbol: boolean;
}

export interface AccountingTableRow {
  kind: AccountingRowKind;
  cells: AccountingCellRawValue[];
  note?: string | null;
  ruleAbove?: AccountingRuleAbove;
  ruleBelow?: AccountingRuleBelow;
}

export interface AccountingTableBlock {
  kind: 'accounting_table';
  caption?: string | null;
  /** Explicit column width ratios summing to 1.0 (never forced equal-width for multi-column schedules). */
  columnWidthRatios: number[];
  columns: AccountingTableColumn[];
  rows: AccountingTableRow[];
  repeatHeaderOnPageBreak: true;
}

export interface SignatureSigner {
  name: string;
  title: string;
  dateLabel?: string;
}

export interface SignatureCertificationBlock {
  kind: 'signature_certification';
  heading?: string | null;
  certificationText: string;
  signers: SignatureSigner[];
}

export interface FootnoteItem {
  id: string;
  label?: string | null;
  text: string;
}

export interface FootnoteListBlock {
  kind: 'footnote_list';
  heading?: string | null;
  items: FootnoteItem[];
}

export type CanonicalBlock =
  | CoverBlock
  | LetterSalutationBlock
  | SectionHeadingBlock
  | ParagraphBlock
  | KeyValueGridBlock
  | AccountingTableBlock
  | SignatureCertificationBlock
  | FootnoteListBlock;

export interface AttachmentManifestItem {
  id: string;
  label: string;
  required: boolean;
  status: string;
  storagePath?: string | null;
  mimeType?: string | null;
  sha256?: string | null;
}

export interface WorkspaceDiagnostics {
  blockedLabels: string[];
  unrecordedFields: string[];
  warnings: string[];
}

export interface CanonicalDocument {
  schemaVersion: 1;
  archetype: CanonicalDocumentArchetype;
  issuer: CanonicalIssuer;
  recipient?: CanonicalRecipient | null;
  meta: CanonicalDocumentMeta;
  blocks: CanonicalBlock[];
  attachments: AttachmentManifestItem[];
  workspaceDiagnostics: WorkspaceDiagnostics;
}
