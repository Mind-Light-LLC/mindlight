export interface PromoteNonprofit {
  id?: string;
  name?: string;
}

/**
 * The recruitment numbers, all four scoped to the volunteer funnel.
 *
 * `pageViews` and `enquiries` count ONLY the two events `/volunteer/:orgRef`
 * emits. The field this replaced, also called `pageViews`, counted every
 * `page_view` and `profile_view` event the organization had ever recorded and
 * was then divided into a 30 day roster count to produce a conversion rate.
 * Neither number described the funnel, so the ratio described nothing.
 */
export interface PromoteStats {
  /** People added to the roster in the last 30 days, by signup or by import. */
  newVolunteers: number;
  /** Views of the public volunteer page in the last 30 days. */
  pageViews: number;
  /** Visitors who opened a message to the team in the last 30 days. */
  enquiries: number;
  /** Postings a visitor to that page can actually see right now. */
  activeOpportunities: number;
}

export interface PromoteCampaign {
  id: string;
  name: string;
  status?: string;
  start_date?: string;
  end_date?: string;
  goal?: number;
  raised?: number;
  donor_count?: number;
  created_at?: string;
}

export interface CopyButtonProps {
  text: string;
}
