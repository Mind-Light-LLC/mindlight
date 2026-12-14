/**
 * Shared Side Portal & Donor Card Popup wire contract.
 *
 * Dispatched on `window` so card popups, reports, and segment tables can stage
 * or open grounded live drafts and briefs in `WorkspaceSidePortal` while cleanly
 * closing any open card modal.
 */
export const OPEN_SIDE_PORTAL_EVENT = 'ml-open-side-portal' as const;
export const CLOSE_DONOR_CARD_POPUP_EVENT = 'ml-close-donor-card-popup' as const;

export interface SidePortalLiveDraftRecipient {
  name: string;
  email: string;
  donorId?: string;
}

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
  initialBody?: string;
  fallbackBody: string;
  prompt: string;
  citations: string[];
  autoStream: boolean;
}

export interface SidePortalEventDetail {
  action: 'open';
  tab: 'live_draft';
  backgroundOnly?: boolean;
  liveDraft: SidePortalLiveDraftPayload;
}

/**
 * Stage a draft silently in the Side Portal without closing the current popup,
 * so inline preview edits and Side Portal stay synchronized.
 */
export function stageLiveDraftInSidePortal(liveDraft: SidePortalLiveDraftPayload): void {
  if (typeof window === 'undefined') return;
  const detail: SidePortalEventDetail = {
    action: 'open',
    tab: 'live_draft',
    backgroundOnly: true,
    liveDraft: { ...liveDraft, autoStream: false },
  };
  window.dispatchEvent(new CustomEvent<SidePortalEventDetail>(OPEN_SIDE_PORTAL_EVENT, { detail }));
}

/**
 * Close the active donor card popup (both via prop callback and window event)
 * and open the live draft composer in the Side Portal.
 */
export function openLiveDraftInSidePortal(
  liveDraft: SidePortalLiveDraftPayload,
  onCloseModal?: () => void,
): void {
  onCloseModal?.();
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CLOSE_DONOR_CARD_POPUP_EVENT));
  const detail: SidePortalEventDetail = {
    action: 'open',
    tab: 'live_draft',
    liveDraft,
  };
  window.dispatchEvent(new CustomEvent<SidePortalEventDetail>(OPEN_SIDE_PORTAL_EVENT, { detail }));
}

export {
  buildBandDonorBriefLiveDraft,
  buildBandStewardshipLiveDraft,
  buildCohortMailerLiveDraft,
  buildLapsedCheckInLiveDraft,
  buildStatementCoverLiveDraft,
  buildThankYouLiveDraft,
} from './reportDraftBuilders';
