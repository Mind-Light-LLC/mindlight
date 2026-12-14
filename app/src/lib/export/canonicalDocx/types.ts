/**
 * Structural TypeScript interfaces for the native styled `.docx` twin.
 *
 * Matches `CanonicalDocument` (schemaVersion: 1) and `DocumentStyleProfile`
 * 1:1 via structural typing so external correspondence, grant applications,
 * financial schedules, and funder progress reports compile into editable
 * OOXML Word archives with zero software fingerprint when `zeroFingerprint`
 * is active.
 */

export const CANONICAL_DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export type CanonicalDocxArchetype =
  | 'formal_letter_loi'
  | 'full_grant_proposal'
  | 'financial_schedule'
  | 'funder_progress_report'
  | 'board_packet'
  | 'annual_impact_report'
  | 'tax_acknowledgment';

export interface CanonicalDocxIssuer {
  displayName: string;
  legalName?: string | null;
  ein?: string | null;
  addressLine?: string | null;
  phone?: string | null;
  website?: string | null;
  logoUrl?: string | null;
  accentHex?: string | null;
}

export interface CanonicalDocxRecipient {
  organizationName: string;
  contactName?: string | null;
  contactTitle?: string | null;
  addressLine?: string | null;
}

export interface CanonicalDocxMeta {
  title: string;
  subtitle?: string | null;
  preparedDate: string;
  periodLabel?: string | null;
  zeroFingerprint: boolean;
  includeVerificationSeal: boolean;
  draftWatermark: boolean;
}

export interface CanonicalDocxInlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  monospace?: boolean;
  footnoteRef?: string | null;
}

export interface CanonicalDocxCoverBlock {
  kind: 'cover';
  eyebrow?: string | null;
  title: string;
  subtitle?: string | null;
  preparedFor?: string | null;
  preparedDate?: string | null;
}

export interface CanonicalDocxLetterSalutationBlock {
  kind: 'letter_salutation';
  dateLine: string;
  recipientLines: readonly string[];
  subjectLine?: string | null;
  salutation: string;
}

export interface CanonicalDocxSectionHeadingBlock {
  kind: 'section_heading';
  id?: string;
  level: 1 | 2 | 3;
  title: string;
  numberLabel?: string | null;
  keepWithNext: true;
}

export type CanonicalDocxParagraphAlign = 'left' | 'right' | 'center' | 'justify';

export interface CanonicalDocxParagraphBlock {
  kind: 'paragraph';
  runs: readonly CanonicalDocxInlineRun[];
  align?: CanonicalDocxParagraphAlign;
  indentLevel?: number;
  listItem?: { ordered: boolean; index?: number } | null;
}

export interface CanonicalDocxKeyValueItem {
  label: string;
  value: string;
  note?: string | null;
}

export interface CanonicalDocxKeyValueGridBlock {
  kind: 'key_value_grid';
  columns?: 1 | 2 | 3;
  items: readonly CanonicalDocxKeyValueItem[];
}

export type CanonicalDocxColumnAlign = 'left' | 'right' | 'center';
export type CanonicalDocxColumnFormat = 'text' | 'currency_cents' | 'integer' | 'percent';
export type CanonicalDocxRowKind = 'data' | 'subtotal' | 'total' | 'section_group';
export type CanonicalDocxRuleAbove = 'none' | 'single';
export type CanonicalDocxRuleBelow = 'none' | 'single' | 'double';
export type CanonicalDocxCellValue = string | number | null;

export interface CanonicalDocxTableColumn {
  key: string;
  label: string;
  align: CanonicalDocxColumnAlign;
  format: CanonicalDocxColumnFormat;
  cpaFirstAndTotalCurrencySymbol: boolean;
}

export interface CanonicalDocxTableRow {
  kind: CanonicalDocxRowKind;
  cells: readonly CanonicalDocxCellValue[];
  note?: string | null;
  ruleAbove?: CanonicalDocxRuleAbove;
  ruleBelow?: CanonicalDocxRuleBelow;
}

export interface CanonicalDocxAccountingTableBlock {
  kind: 'accounting_table';
  caption?: string | null;
  columnWidthRatios: readonly number[];
  columns: readonly CanonicalDocxTableColumn[];
  rows: readonly CanonicalDocxTableRow[];
  repeatHeaderOnPageBreak?: boolean;
}

export interface CanonicalDocxSigner {
  name: string;
  title: string;
  dateLabel?: string;
}

export interface CanonicalDocxSignatureBlock {
  kind: 'signature_certification';
  heading?: string | null;
  certificationText: string;
  signers: readonly CanonicalDocxSigner[];
}

export interface CanonicalDocxFootnoteItem {
  id: string;
  label?: string | null;
  text: string;
}

export interface CanonicalDocxFootnoteListBlock {
  kind: 'footnote_list';
  heading?: string | null;
  items: readonly CanonicalDocxFootnoteItem[];
}

export type CanonicalDocxBlock =
  | CanonicalDocxCoverBlock
  | CanonicalDocxLetterSalutationBlock
  | CanonicalDocxSectionHeadingBlock
  | CanonicalDocxParagraphBlock
  | CanonicalDocxKeyValueGridBlock
  | CanonicalDocxAccountingTableBlock
  | CanonicalDocxSignatureBlock
  | CanonicalDocxFootnoteListBlock;

export interface CanonicalDocxAttachment {
  id: string;
  label: string;
  required: boolean;
  status: string;
  storagePath?: string | null;
  mimeType?: string | null;
  sha256?: string | null;
}

export interface CanonicalDocxWorkspaceDiagnostics {
  blockedLabels: readonly string[];
  unrecordedFields: readonly string[];
  warnings: readonly string[];
}

export interface CanonicalDocxDocument {
  schemaVersion: 1;
  archetype: CanonicalDocxArchetype;
  issuer: CanonicalDocxIssuer;
  recipient?: CanonicalDocxRecipient | null;
  meta: CanonicalDocxMeta;
  blocks: readonly CanonicalDocxBlock[];
  attachments: readonly CanonicalDocxAttachment[];
  workspaceDiagnostics: CanonicalDocxWorkspaceDiagnostics;
}

export type CanonicalDocxLogoAlignment = 'left' | 'center' | 'right' | 'none';
export type CanonicalDocxPageNumberStyle =
  'page_x_of_y' | 'numeric_only' | 'omit_first_page' | 'none';
export type CanonicalDocxTableStyle = 'classic_accounting' | 'minimal_rules' | 'tinted_header';

export interface CanonicalDocxStyleProfile {
  pageSize: 'letter' | 'a4';
  marginsPt: { top: number; right: number; bottom: number; left: number };
  typography: {
    headingFamily: string;
    bodyFamily: string;
    monoFamily: string;
    baseSizePt: number;
    lineHeight: number;
    paragraphSpacingPt: number;
    headingScale: [number, number, number];
  };
  letterheadLayout: {
    logoAlignment: CanonicalDocxLogoAlignment;
    logoMaxWidthPt: number;
    logoMaxHeightPt: number;
    showFirstPageRule: boolean;
    runningHeaderOnSubsequentPages: boolean;
    pageNumberStyle: CanonicalDocxPageNumberStyle;
  };
  palette: {
    paperHex: string;
    inkHex: string;
    mutedInkHex: string;
    ruleHex: string;
    accentHex: string | null;
  };
  tableStyle: CanonicalDocxTableStyle;
  zeroFingerprint: boolean;
}

export interface CanonicalDocxStyleOverrides {
  pageSize?: CanonicalDocxStyleProfile['pageSize'];
  marginsPt?: Partial<CanonicalDocxStyleProfile['marginsPt']>;
  typography?: Partial<CanonicalDocxStyleProfile['typography']>;
  letterheadLayout?: Partial<CanonicalDocxStyleProfile['letterheadLayout']>;
  palette?: Partial<CanonicalDocxStyleProfile['palette']>;
  tableStyle?: CanonicalDocxStyleProfile['tableStyle'];
  zeroFingerprint?: boolean;
}

export const DEFAULT_CANONICAL_DOCX_STYLE_PROFILE: CanonicalDocxStyleProfile = {
  pageSize: 'letter',
  marginsPt: { top: 72, right: 72, bottom: 72, left: 72 },
  typography: {
    headingFamily: 'Georgia',
    bodyFamily: 'Georgia',
    monoFamily: 'Courier New',
    baseSizePt: 11,
    lineHeight: 1.15,
    paragraphSpacingPt: 6,
    headingScale: [1.6, 1.3, 1.1],
  },
  letterheadLayout: {
    logoAlignment: 'left',
    logoMaxWidthPt: 120,
    logoMaxHeightPt: 48,
    showFirstPageRule: true,
    runningHeaderOnSubsequentPages: true,
    pageNumberStyle: 'page_x_of_y',
  },
  palette: {
    paperHex: '#ffffff',
    inkHex: '#14110b',
    mutedInkHex: '#5c5b55',
    ruleHex: '#d9d6cd',
    accentHex: null,
  },
  tableStyle: 'classic_accounting',
  zeroFingerprint: true,
};
