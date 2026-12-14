/**
 * Types for the Workspace Side Portal: multi-tab launcher, cross-workspace
 * setup flows (goals, grants, emails, programs, campaigns, events), previous
 * Phil artifacts, and run trace log. No em dashes.
 */

export type PhilGoalDraftCategory =
  'grants_and_gifts' | 'donor_retention' | 'households_served' | 'custom';

export interface PhilGoalDraftV1 {
  version: 1;
  name: string;
  goalType: PhilGoalDraftCategory;
  targetAmount: number;
  currentAmount?: number | null;
  targetDate?: string | null;
  cadence?: string | null;
  description?: string | null;
  citations?: string[];
}

export type SidePortalSetupKind =
  'goal' | 'grant' | 'donor_email' | 'program' | 'campaign' | 'event';

export interface SidePortalLiveDraftRecipient {
  name: string;
  email: string;
  donorId?: string;
}

export interface SidePortalCardWorkbenchSpec {
  key: string;
  title: string;
  page: string;
}

export type SidePortalArtifactLifecycle = 'draft' | 'in_review' | 'approved' | 'published';

export type SidePortalCitationSeal = 'verified' | 'edited_after_citation' | 'uncited';

export interface SidePortalLiveDraftPayload {
  id: string;
  kind: 'stewardship_note' | 'donor_brief' | 'segment_mailer';
  title: string;
  donorName?: string;
  donorEmail?: string;
  donorId?: string | null;
  donationId?: string | null;
  stewardshipKind?: 'thank_you' | 'check_in' | 'welcome';
  recipients?: ReadonlyArray<SidePortalLiveDraftRecipient>;
  audienceLabel?: string;
  subject: string;
  /** Pre-populated or already-streamed body text (editable immediately). */
  initialBody?: string;
  /** Grounded fallback body built from verified gift records if streaming is unavailable or abstains. */
  fallbackBody: string;
  /** Prompt sent to Phil stream when streaming or re-drafting with Phil. */
  prompt: string;
  /** Human-readable verified record citations. */
  citations: string[];
  /** If true, WorkspaceSidePortal streams from Phil immediately upon opening; if false, shows initialBody ready to edit with a Re-draft button. */
  autoStream: boolean;
  /** Cross-domain badge label (defaults to 'Donors' when omitted). */
  domainLabel?: string;
  /** Cross-domain accent color hex (defaults to '#db2777' when omitted). */
  accentHex?: string;
  /** Custom eyebrow in SidePortalLiveDraftView (e.g. 'Finances Memo', 'Grant Section'). */
  eyebrowLabel?: string;
  /** Custom textarea label in SidePortalLiveDraftEditorFields (e.g. 'Treasurer Memo', 'Grant Narrative'). */
  bodyLabel?: string;
  /** Persisted org_artifacts.kind (sanitized so it is never 'nonprofit_report'). */
  artifactKind?: string;
  /** Linked shared org_artifacts row id when persisted or hydrated. */
  orgArtifactId?: string;
  /** Checkpoint version number (1, 2, ...). */
  version?: number;
  /** Lifecycle stage on org_artifacts. */
  lifecycleState?: SidePortalArtifactLifecycle;
  /** FNV-1a hex hash of the body text when citations were attached. */
  sealedBodyHash?: string;
}

export type SidePortalTabKind =
  'launcher' | 'run_log' | 'files' | 'setup' | 'artifact' | 'live_draft' | 'card_workbench';

export interface SidePortalTab {
  id: string;
  kind: SidePortalTabKind;
  label: string;
  setupKind?: SidePortalSetupKind;
  artifactId?: string;
  liveDraftId?: string;
  cardWorkbench?: SidePortalCardWorkbenchSpec;
}

export interface SidePortalArtifactItem {
  id: string;
  conversationId: string;
  conversationTitle: string;
  title: string;
  subtitle: string;
  domainLabel: string;
  accentHex: string;
  timestamp: string | null;
  citations: string[];
  setupKind?: SidePortalSetupKind;
  externalUrl?: string | null;
  liveDraftId?: string;
  orgArtifactId?: string;
}

export interface SidePortalRunLogEntry {
  id: string;
  conversationTitle: string;
  timestamp: string | null;
  summary: string;
  steps: string[];
  citationCount: number;
}

export interface SidePortalSetupField {
  key: string;
  label: string;
  choices: readonly string[];
  defaultIndex: number;
}

export interface SidePortalSetupSpec {
  kind: SidePortalSetupKind;
  shortLabel: string;
  title: string;
  domainLabel: string;
  accentHex: string;
  actionName: string | null;
  destinationLabel: string;
  confirmLabel: string;
  fields: readonly SidePortalSetupField[];
}

export interface SidePortalSetupPreview {
  eyebrow: string;
  headline: string;
  summaryLines: string[];
  citations: string[];
  progressPercent?: number;
}

export const OPEN_SIDE_PORTAL_EVENT = 'ml-open-side-portal' as const;
export const SIDE_PORTAL_CARD_COMMAND_EVENT = 'ml-phil-card-command' as const;

export interface OpenSidePortalDetail {
  action?: 'open' | 'close' | 'toggle';
  tab?: SidePortalTabKind;
  setupKind?: SidePortalSetupKind;
  artifactId?: string;
  url?: string;
  wide?: boolean;
  backgroundOnly?: boolean;
  liveDraft?: SidePortalLiveDraftPayload;
  cardWorkbench?: SidePortalCardWorkbenchSpec;
}

export function openSidePortal(detail: OpenSidePortalDetail = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenSidePortalDetail>(OPEN_SIDE_PORTAL_EVENT, { detail }));
}
