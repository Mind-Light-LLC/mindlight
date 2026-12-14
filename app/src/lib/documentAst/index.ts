export type {
  AccountingCellRawValue,
  AccountingColumnAlign,
  AccountingColumnFormat,
  AccountingRowKind,
  AccountingRuleAbove,
  AccountingRuleBelow,
  AccountingTableBlock,
  AccountingTableColumn,
  AccountingTableRow,
  AttachmentManifestItem,
  CanonicalBlock,
  CanonicalDocument,
  CanonicalDocumentArchetype,
  CanonicalDocumentMeta,
  CanonicalIssuer,
  CanonicalRecipient,
  CoverBlock,
  FootnoteItem,
  FootnoteListBlock,
  InlineRun,
  KeyValueGridBlock,
  KeyValueGridItem,
  LetterSalutationBlock,
  ParagraphAlign,
  ParagraphBlock,
  ParagraphListItem,
  SectionHeadingBlock,
  SignatureCertificationBlock,
  SignatureSigner,
  WorkspaceDiagnostics,
} from './types';

export {
  ACCOUNTING_NOT_RECORDED,
  deriveColumnWidthRatios,
  formatAccountingCell,
  formatAccountingCurrencyCents,
  formatAccountingTableRows,
  type ColumnWidthInput,
  type FormatAccountingCurrencyOptions,
} from './accountingTable';

export {
  buildAccountingTableFromGrid,
  compileFunderReportToAst,
  compileGrantApplicationToAst,
  compilePacketToAst,
  type CompileFunderReportAstOptions,
  type CompilePacketAstOptions,
  type GrantAnswersAstInput,
  type GrantApplicationAstInput,
  type GrantGridColumnInput,
  type GrantGridTableInput,
  type GrantProposalAstInput,
} from './compilers';

export {
  validateCanonicalDocument,
  type CanonicalValidationIssue,
  type CanonicalValidationResult,
} from './validators';

export { parseHexColorToRgb, stampZeroFingerprintPdfFooter, type PdfRgbTuple } from './pdfFooter';
