/**
 * @module features/design-partner
 *
 * Homepage design partner announcement strip. Import only via this
 * barrel. No deep imports.
 */
export {
  default as DesignPartnerAnnouncementBar,
  ANNOUNCEMENT_BAR_HEIGHT,
} from './DesignPartnerAnnouncementBar';
export { useAnnouncementDismissal } from './useAnnouncementDismissal';
export type { AnnouncementDismissal } from './useAnnouncementDismissal';
export { TERMS, TERM_OPTIONS } from './designPartnerContent';
export type { DesignPartnerTermId, DesignPartnerTermOption } from './designPartnerContent';
