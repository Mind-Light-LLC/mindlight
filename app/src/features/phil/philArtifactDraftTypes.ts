type PhilIntakeFieldKindV1 =
  | 'text'
  | 'textarea'
  | 'number'
  | 'email'
  | 'date'
  | 'datetime-local'
  | 'select'
  /** USD-formatted number input with $ prefix. */
  | 'currency'
  /** Free-text venue / address with Mapbox-powered autocomplete suggestions when token present. */
  | 'address'
  /** Workspace program picker (loads via `optionsSource: 'nonprofit_programs'`). */
  | 'program_picker'
  /** Workspace grant picker (loads via `optionsSource: 'nonprofit_open_grants'`). */
  | 'grant_picker'
  /** Large numbered rows - single choice; provide same `options` as `kind: 'select'`. */
  | 'choice_cards'
  /** Slider for target USD amounts; pair with `sliderMin` / `sliderMax` / `sliderStep`. */
  | 'currency_slider';

/** Workspace-scoped option loaders for picker-shaped fields. */
export type PhilIntakeFieldOptionsSourceV1 =
  'nonprofit_team_roster' | 'nonprofit_programs' | 'nonprofit_open_grants';

export interface PhilIntakeFormFieldV1 {
  id: string;
  label: string;
  kind?: PhilIntakeFieldKindV1;
  placeholder?: string;
  /** Pre-filled value (e.g. from model). */
  value?: string;
  rows?: number;
  /** Required for `kind: 'select'` or `choice_cards` (static choices). */
  options?: Array<{ value: string; label: string }>;
  /** Appends loaded options after `options` (e.g. team members for approval routing, programs/grants for pickers). */
  optionsSource?: PhilIntakeFieldOptionsSourceV1;
  /** Inclusive USD bound for `kind: 'currency_slider'`. */
  sliderMin?: number;
  sliderMax?: number;
  sliderStep?: number;
}

/** Versioned inline intake card; always submitted through `assistantActions.execute`. */
export interface PhilIntakeFormV1 {
  version: 1;
  domainKey: string;
  /** `assistantActions` name (e.g. `event-create`). */
  assistantAction: string;
  /** Tab to badge and optional navigation (e.g. `events`). */
  modeKey: string;
  /** Audit / ASSISTANT_NAMES key (e.g. `events`). */
  assistantAuditKey?: string;
  title?: string;
  intro?: string;
  fields: PhilIntakeFormFieldV1[];
}

/** Queued program drafts from website import orchestration (chat-native preview). */
export interface PhilDraftBundleItemV1 {
  workItemId: string;
  domain: 'program';
  title: string;
  bullets: string[];
  confidence: number | null;
  selected?: boolean;
}

export interface PhilDraftBundleV1 {
  version: 1;
  kind: 'website_import_programs';
  orchestrationRunId: string;
  siteUrl: string | null;
  items: PhilDraftBundleItemV1[];
}

/** Section in a program artifact draft (`generate_program_artifact` tool). */
interface PhilProgramArtifactSectionV1 {
  id: string;
  heading: string;
  bodyMarkdown: string;
}

/** Typed program document draft from Phil v2 (`program_artifacts` after approval). */
export interface PhilProgramArtifactDraftV1 {
  version: 1;
  programId: string;
  artifactType: string;
  title: string;
  content: { sections: PhilProgramArtifactSectionV1[] };
  lifecycleState?: string;
}

/** Vendor directory draft from `generate_vendor_artifact`. */
export interface PhilVendorArtifactDraftV1 {
  version: 1;
  title: string;
  vendorName: string;
  vendorType?: string;
  paymentTerms?: string;
  w9OnFile?: boolean;
  lifecycleState?: 'draft' | 'pending_approval' | 'approved' | 'dismissed';
}

/** Expense request draft from `generate_expense_request_artifact`. */
export interface PhilExpenseRequestDraftV1 {
  version: 1;
  title: string;
  amountCents?: number;
  category?: string;
  vendorName?: string;
  memo?: string;
  lifecycleState?: 'draft' | 'pending_approval' | 'approved' | 'dismissed';
}

/** Vendor invoice draft from `generate_vendor_invoice_artifact`. */
export interface PhilVendorInvoiceDraftV1 {
  version: 1;
  title: string;
  vendorName: string;
  invoiceNumber?: string;
  amountCents?: number;
  dueDate?: string;
  lifecycleState?: 'draft' | 'pending_approval' | 'approved' | 'dismissed';
}
