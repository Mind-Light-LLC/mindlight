/**
 * What every card on the Compliance card page reads, and the pure folds that build it from
 * today's hooks. Types and folds only, so face models and their tests never load React or
 * the network. `CompliancePageDataProvider.tsx` fills it; `compliancePageFixture.ts` fakes it.
 */
import type { OrgAssertionRow } from '@api';
import type { CompliancePosture } from '@mindlight/compliance';
import type { AwardReportObligationsSlice } from '../../compliance/nextReportOwedModel';
import type { CompliancePostureState } from '../../compliance/useCompliancePosture';
import type { VerificationSurfaceData } from '../../hooks/useVerificationSurfaceData';
import type {
  MapPresenceInput,
  VerificationSurfaceModel,
} from '../../projection/verificationProjection';

/** Where one read stands. A card draws loading, could not load (with retry), or its data. */
export type ComplianceReadState = 'loading' | 'failed' | 'ready';

export interface ComplianceRead {
  state: ComplianceReadState;
  /** The read's own message, when it failed. */
  error: string | null;
}

export interface CompliancePageReads {
  /** The obligation engine over the organization's own records. */
  obligations: ComplianceRead;
  /** The public map listing. */
  listing: ComplianceRead;
  /** The facts on the organization's record. Ready and empty while the record model is dark. */
  orgRecord: ComplianceRead;
}

/** The person acting for the organization, as the Identity tab reads them. */
export interface ComplianceIdentity {
  email: string | null;
  emailVerified: boolean;
  phone: string | null;
  phoneVerified: boolean;
}

/** What today's tab bodies take beyond the card data. Only pop-ups that reuse them read it. */
export interface ComplianceTabBodies {
  /** Today's posture hook, whole, so a pop-up feeds `CompliancePanel` with no second read. */
  posture: CompliancePostureState;
  /** Today's verification read, whole: attestations, the signing key and their failure flags. */
  surface: VerificationSurfaceData;
}

export interface CompliancePageData {
  /** Null when no organization is open. */
  nonprofitId: string | null;
  /** The organization row as the workspace holds it, which the engine and tab bodies read. */
  nonprofit: Record<string, unknown> | null;
  identity: ComplianceIdentity;
  /** The organization's 501(c)(3) status is confirmed from IRS records. */
  orgVerified: boolean;
  /** Today's verification projection: the status and the two go-live gates. */
  model: VerificationSurfaceModel;
  /** Null when there is no listing, and also when its read failed: read `reads.listing`. */
  mapPresence: MapPresenceInput | null;
  /** Null until the engine has run, and when no organization is open. */
  posture: CompliancePosture | null;
  /** Records the engine could not read. What depends on them is not checked, never passed. */
  unreadableSources: string[];
  /** The record model's dark gate (`orgRecordModelV2Enabled`). Off, its cards stay hidden. */
  orgRecordVisible: boolean;
  /** Every assertion row read for the record, history included. Empty while dark. */
  orgFacts: OrgAssertionRow[];
  /** Post-award grant reporting milestones and award records merged for GR-13. */
  awardReports?: AwardReportObligationsSlice;
  reads: CompliancePageReads;
  /** Leadership, outside demo and read-only workspaces, as the tabs decide it today. */
  canAct: boolean;
  /** Null in a fixture or a preview, where there is nothing live to open. Cards never read it. */
  bodies: ComplianceTabBodies | null;
  /** Runs the engine again and reads the record again. The listing read has no retry yet. */
  retry: () => void;
}

const READY: ComplianceRead = { state: 'ready', error: null };
const LOADING: ComplianceRead = { state: 'loading', error: null };

/** Org statuses that count the organization step as done, as `VerificationView` holds them. */
const ORG_VERIFIED_STATUSES: ReadonlySet<string> = new Set(['document_verified', 'fully_verified']);

/** One read's state from a hook's own loading flag and message. A message wins. */
export function readOf(loading: boolean, error: string | null): ComplianceRead {
  if (error) return { state: 'failed', error };
  return loading ? LOADING : READY;
}

/** The engine's read. With no posture after loading there was no organization to check. */
export function obligationsRead(
  loading: boolean,
  posture: CompliancePosture | null,
): ComplianceRead {
  if (loading) return LOADING;
  return posture ? READY : { state: 'failed', error: 'No organization is open.' };
}

export function isOrgVerified(status: string | null | undefined): boolean {
  return typeof status === 'string' && ORG_VERIFIED_STATUSES.has(status);
}

type Loose = Record<string, unknown> | null | undefined;

const text = (row: Loose, key: string): string | null => {
  const value = row?.[key];
  return typeof value === 'string' && value.length > 0 ? value : null;
};

/** Who is acting, from the session and the profile, exactly as the Identity tab derives it. */
export function identityOf(user: Loose, profile: Loose): ComplianceIdentity {
  return {
    email: text(user, 'email') ?? text(profile, 'email'),
    emailVerified: Boolean(text(user, 'email_confirmed_at')),
    phone: text(profile, 'phone') ?? text(profile, 'phone_number'),
    phoneVerified: Boolean(text(profile, 'phone_verified_at')),
  };
}

/**
 * The record's current facts by field key. Rows arrive newest first, so the first open row
 * (`valid_to` null) for a key is the fact that stands; closed rows are history.
 */
export function currentFacts(rows: readonly OrgAssertionRow[]): Map<string, OrgAssertionRow> {
  const facts = new Map<string, OrgAssertionRow>();
  for (const row of rows) {
    if (row.valid_to === null && !facts.has(row.field_key)) facts.set(row.field_key, row);
  }
  return facts;
}
