import type { CSSProperties } from 'react';
import { Send, DollarSign, FileText, CheckCircle2, Clock, AlertCircle } from 'lucide-react';

export const fmtCents = (cents) =>
  `$${((cents || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const EXPENSE_CATEGORIES = [
  { id: 'meals', label: '🍽️ Meals & Food', color: '#f59e0b' },
  { id: 'travel', label: '✈️ Travel', color: '#3b82f6' },
  { id: 'supplies', label: '📎 Supplies', color: '#10b981' },
  { id: 'mileage', label: '🚗 Mileage', color: '#8b5cf6' },
  { id: 'equipment', label: '🎥 Equipment', color: '#ef4444' },
  { id: 'software', label: '💻 Software', color: '#06b6d4' },
  { id: 'event', label: '🎪 Event Costs', color: '#ec4899' },
  { id: 'other', label: '📦 Other', color: '#888' },
];

export const REQUEST_STATUSES = {
  draft: { label: 'Draft', color: '#888', bg: 'rgba(136,136,136,0.08)', icon: FileText },
  submitted: { label: 'Submitted', color: '#3b82f6', bg: 'rgba(59,130,246,0.08)', icon: Send },
  under_review: {
    label: 'Under Review',
    color: '#f59e0b',
    bg: 'rgba(245,158,11,0.08)',
    icon: Clock,
  },
  approved: {
    label: 'Approved',
    color: '#10b981',
    bg: 'rgba(16,185,129,0.08)',
    icon: CheckCircle2,
  },
  reimbursed: {
    label: 'Reimbursed',
    color: '#8b5cf6',
    bg: 'rgba(139,92,246,0.08)',
    icon: DollarSign,
  },
  /** API writes `rejected`; label stays "Denied" for staff copy. */
  rejected: { label: 'Denied', color: '#ef4444', bg: 'rgba(239,68,68,0.08)', icon: AlertCircle },
};

/** Statuses an admin can still approve or deny. */
export const REVIEWABLE_STATUSES = new Set(['submitted', 'under_review', 'pending']);

export interface ExpenseRequestInput {
  description: string;
  amount: number;
  category: string;
  expense_date: string;
  notes: string | null;
  /** Storage url of the uploaded receipt, or null when none was attached. */
  receipt_url: string | null;
}

export interface QuickSubmitFormProps {
  /** Resolves only after a saved request is acknowledged; rejects failed or empty saves. */
  onSubmit: (request: ExpenseRequestInput) => Promise<void>;
  onCancel?: () => void;
  /** Required to file the receipt against the organisation. */
  nonprofitId: string;
}

export const EXPENSE_SUBMISSION_ERROR = 'Could not confirm that your expense was saved.';

export const EXPENSE_FORM_GRID_STYLE: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 16rem), 1fr))',
  gap: '1.25rem',
  marginBottom: '1.25rem',
  minWidth: 0,
};

export const EXPENSE_FORM_ICON_STYLE: CSSProperties = {
  width: '44px',
  height: '44px',
  borderRadius: '14px',
  background: 'rgba(34, 197, 94,0.08)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
};

export const expenseSubmitButtonStyle = (
  canSubmit: boolean,
  isSubmitting: boolean,
): CSSProperties => ({
  padding: '0.75rem 2rem',
  borderRadius: '14px',
  border: 'none',
  background: canSubmit
    ? 'linear-gradient(135deg, #22c55e, #059669)'
    : 'var(--ml-color-border-subtle, #eee)',
  color: canSubmit ? '#fff' : 'var(--ml-color-text-muted, #aaa)',
  fontSize: '0.9rem',
  fontWeight: '700',
  cursor: isSubmitting ? 'wait' : canSubmit ? 'pointer' : 'not-allowed',
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  boxShadow: canSubmit ? '0 4px 14px rgba(34, 197, 94,0.3)' : 'none',
});
