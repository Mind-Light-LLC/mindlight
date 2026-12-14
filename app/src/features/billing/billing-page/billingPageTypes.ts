export interface BillingInvoice {
  id?: string;
  number?: string | null;
  date?: string | null;
  amount?: string | number | null;
  status?: string | null;
  pdfUrl?: string | null;
  hostedInvoiceUrl?: string | null;
}

export interface BillingPaymentMethod {
  id: string;
  brand?: string | null;
  last4?: string | null;
  expMonth?: number | string | null;
  expYear?: number | string | null;
  isDefault?: boolean;
}

export interface BillingDonationRecord {
  id?: string;
  created_at: string;
  amount?: number | null;
  nonprofits?: {
    name?: string | null;
    logo_url?: string | null;
    ein?: string | null;
  } | null;
}

export interface BillingTicketRecord {
  id?: string;
  createdAt: string;
  grossAmount?: number | null;
  event?: {
    title?: string | null;
  } | null;
}

export interface BillingRsvpRecord {
  id?: string;
  created_at: string;
  nonprofit_events?: {
    title?: string | null;
  } | null;
}

export interface BillingRecordsData {
  donations: BillingDonationRecord[];
  tickets: BillingTicketRecord[];
  rsvps: BillingRsvpRecord[];
  paymentMethods: BillingPaymentMethod[];
  invoices: BillingInvoice[];
  usage: Record<string, unknown> | null;
}

export interface BillingUser {
  id: string;
  email?: string | null;
  user_type?: string | null;
}

export type BillingWorkspaceAccess = {
  accessState?: string;
  nonprofitId?: string | null;
  identityType?: string;
  pendingNonprofitId?: string | null;
  pending_nonprofit_id?: string | null;
};

export type BillingProfile = {
  id?: string;
  full_name?: string | null;
  email?: string | null;
  contact_email?: string | null;
  user_type?: string | null;
  nonprofit_id?: string | null;
  account_intent?: string | null;
  stripe_customer_id?: string | null;
  workspaceAccess?: BillingWorkspaceAccess | null;
} | null;

export interface BillingOrganization {
  id: string;
  name?: string | null;
  ein?: string | null;
  logo_url?: string | null;
  plan_type?: string | null;
  stripe_customer_id?: string | null;
  subscription_status?: string | null;
  owner_name?: string | null;
}
