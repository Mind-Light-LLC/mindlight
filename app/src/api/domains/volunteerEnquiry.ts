import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

/**
 * Client callers for the volunteer-enquiry Edge function, the ONLY door
 * through which a volunteer enquiry moves (docs/product/COORDINATION_LOOP.md,
 * steps 3 and 4). The browser holds no write grant on
 * public.volunteer_enquiries, so there is no table write here and never will
 * be: every method is an invoke, the function re-derives authority from the
 * JWT, and decided_by is stamped server-side.
 *
 * `submit` runs with no session: api.invoke sends the anon key when nobody is
 * signed in, which is exactly the stranger on /volunteer/:org.
 *
 * `@api` contract: invoke never throws; callers destructure `error`.
 */

const ENQUIRY_FUNCTION = 'volunteer-enquiry';

export interface SubmitVolunteerEnquiryParams {
  nonprofitId: string;
  opportunityId: string;
  name: string;
  email: string;
  note?: string;
  /** Honeypot. A person never fills it; the form renders it out of sight. */
  website?: string;
}

/** What the door tells the stranger once the row exists. */
export interface VolunteerEnquiryReceipt {
  accepted: boolean;
  enquiryId: string | null;
  organizationName: string;
  sentence: string;
}

export interface DecideVolunteerEnquiryParams {
  nonprofitId: string;
  enquiryId: string;
}

export type VolunteerEnquiryStatus = 'pending' | 'confirming' | 'confirmed' | 'declined';

/** The row as the organization reads it (RLS: active members only). */
export interface VolunteerEnquiryRow {
  id: string;
  nonprofit_id: string;
  opportunity_id: string | null;
  opportunity_snapshot: { title?: string | null; status?: string | null } | null;
  name: string;
  email: string;
  note: string | null;
  status: VolunteerEnquiryStatus;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
  updated_at: string;
}

export const volunteerEnquiryApi = {
  /** The stranger's proposal. No session needed. */
  submit: (params: SubmitVolunteerEnquiryParams): Promise<ApiResponse<VolunteerEnquiryReceipt>> =>
    api.invoke(ENQUIRY_FUNCTION, { action: 'submit', ...params }) as Promise<
      ApiResponse<VolunteerEnquiryReceipt>
    >,

  /**
   * A member with approval authority accepts: the confirmation is staged into
   * the outbound queue (not sent) and the enquiry becomes confirming.
   */
  confirm: (
    params: DecideVolunteerEnquiryParams & { subject?: string; body?: string },
  ): Promise<ApiResponse> => api.invoke(ENQUIRY_FUNCTION, { action: 'confirm', ...params }),

  /** A member with approval authority declines. Nothing is sent. */
  decline: (params: DecideVolunteerEnquiryParams & { note?: string }): Promise<ApiResponse> =>
    api.invoke(ENQUIRY_FUNCTION, { action: 'decline', ...params }),

  /** The organization's enquiries, newest first. A plain RLS read. */
  list: (nonprofitId: string) =>
    api.query('volunteer_enquiries', (q) =>
      q
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
    ) as Promise<ApiResponse<VolunteerEnquiryRow[]>>,
};
