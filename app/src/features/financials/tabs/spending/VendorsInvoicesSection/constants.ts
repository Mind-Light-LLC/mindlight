export const VENDOR_CATEGORIES = [
  { value: 'professional_services', label: 'Professional Services', emoji: '⚖️' },
  { value: 'creative_services', label: 'Creative & Media', emoji: '🎬' },
  { value: 'technology', label: 'Technology & Software', emoji: '💻' },
  { value: 'food_catering', label: 'Food & Catering', emoji: '🍽️' },
  { value: 'facilities', label: 'Facilities & Maintenance', emoji: '🏢' },
  { value: 'office_supplies', label: 'Office & Supplies', emoji: '📎' },
  { value: 'insurance', label: 'Insurance', emoji: '🛡️' },
  { value: 'printing_marketing', label: 'Printing & Marketing', emoji: '📢' },
  { value: 'travel', label: 'Travel & Transport', emoji: '✈️' },
  { value: 'other', label: 'Other', emoji: '📦' },
] as const;

export const INVOICE_STATUSES: Record<string, { label: string; color: string; bg: string }> = {
  draft: { label: 'Draft', color: '#888', bg: 'rgba(136,136,136,0.08)' },
  pending: { label: 'Pending Approval', color: '#f59e0b', bg: 'rgba(245,158,11,0.08)' },
  approved: { label: 'Approval recorded', color: '#3b82f6', bg: 'rgba(59,130,246,0.08)' },
  rejected: { label: 'Rejected', color: '#ef4444', bg: 'rgba(239,68,68,0.08)' },
  scheduled: { label: 'Scheduled', color: '#8b5cf6', bg: 'rgba(139,92,246,0.08)' },
  paid: { label: 'Paid', color: '#10b981', bg: 'rgba(16,185,129,0.08)' },
  overdue: { label: 'Overdue', color: '#ef4444', bg: 'rgba(239,68,68,0.08)' },
};

/** Staff-driven transitions. Paid is via Inbox match (Wave B), not a button. */
export const INVOICE_NEXT_ACTION: Record<string, { next: string; label: string } | null> = {
  draft: { next: 'pending', label: 'Submit for approval' },
  pending: null,
  approved: null,
  scheduled: null,
  paid: null,
};

export const PAYMENT_TERMS = [
  { value: 'due_on_receipt', label: 'Due on Receipt' },
  { value: 'net_15', label: 'Net 15' },
  { value: 'net_30', label: 'Net 30' },
  { value: 'net_60', label: 'Net 60' },
] as const;

export const W9_STATUSES = [
  { value: 'not_collected', label: 'Not collected' },
  { value: 'requested', label: 'Requested' },
  { value: 'on_file', label: 'On file' },
  { value: 'expired', label: 'Expired' },
] as const;

export function paymentTermsLabel(value: string | null | undefined): string {
  const hit = PAYMENT_TERMS.find((t) => t.value === value);
  return hit?.label || value || '-';
}

export function w9StatusLabel(value: string | null | undefined): string {
  const hit = W9_STATUSES.find((t) => t.value === value);
  return hit?.label || value || 'Not collected';
}
