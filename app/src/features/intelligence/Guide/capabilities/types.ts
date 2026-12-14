/**
 * Shapes for the Guide's use-case gallery.
 *
 * `status` and `media` are the two honesty fields, and they are independent.
 * `status` says whether the capability is live in the product; `media` says
 * whether we have footage of it yet. A capability can be `available` with no
 * clip (we have not filmed it), and the gallery must never let the missing clip
 * read as a missing feature, or the placeholder read as a demo.
 */

/** Live in the product today, or built and waiting on its surface to open. */
export type GuideCapabilityStatus = 'available' | 'rolling-out';

export interface GuideCapabilityMedia {
  /** Looping muted clip (mp4/h264). Absent until the capability has been filmed. */
  clip?: string;
  /** Still frame. Doubles as the video poster and as the card thumbnail. */
  poster?: string;
  /** What a viewer sees happen, for screen readers and for the clip's caption. */
  alt: string;
}

export interface GuideCapability {
  id: string;
  /**
   * Workspace item id from `GUIDE_WORKSPACE_ITEMS`. An unknown id falls back to
   * `everywhere` rather than dropping the card.
   */
  workspace: string;
  title: string;
  status: GuideCapabilityStatus;
  icon: string;
  summary: string;
  detail: string;
  how: string[];
  /** The screen this happens on, named as the product names it. */
  window: string;
  media?: GuideCapabilityMedia;
}
