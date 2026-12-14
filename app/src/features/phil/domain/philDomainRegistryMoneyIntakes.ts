/**
 * The two money intakes Phil's domain cards offer: record a donor with their gift, and
 * log an expense. Split out of `philDomainRegistry.ts` (file-size target).
 *
 * Both send amounts as integer cents: a currency field whose id ends in `_cents` is
 * typed in dollars and converted by `buildPhilIntakePayload`. A blank amount is left
 * out, so the receiving handler refuses it rather than saving $0.
 *
 * No `any`. No em dashes.
 */
import type { PhilIntakeFormV1 } from '../types';

export const buildDonorPhilDefaultIntake = (): PhilIntakeFormV1 => ({
  version: 1,
  domainKey: 'donor',
  modeKey: 'donors',
  assistantAction: 'donor-add',
  assistantAuditKey: 'donors',
  title: 'Record a donor',
  intro:
    'We record the **donor and their gift** and route it for approval. The gift amount is needed; nothing is saved as $0.',
  fields: [
    { id: 'name', label: 'Donor name', kind: 'text', placeholder: 'Jamie Lee' },
    { id: 'email', label: 'Email', kind: 'email', placeholder: 'jamie@email.com' },
    // An id ending in `_cents` is entered in dollars and sent as integer cents.
    { id: 'amount_cents', label: 'Gift amount', kind: 'currency', placeholder: '250.00' },
    { id: 'gift_date', label: 'Gift date', kind: 'date' },
    {
      id: 'method',
      label: 'How it was given',
      kind: 'select',
      options: [
        { value: 'check', label: 'Check' },
        { value: 'cash', label: 'Cash' },
        { value: 'card', label: 'Card' },
        { value: 'ach', label: 'Bank transfer (ACH)' },
        { value: 'wire', label: 'Wire' },
        { value: 'online', label: 'Online' },
        { value: 'other', label: 'Other' },
      ],
    },
    { id: 'notes', label: 'Notes', kind: 'textarea', rows: 2 },
  ],
});

export const buildFinancePhilDefaultIntake = (): PhilIntakeFormV1 => ({
  version: 1,
  domainKey: 'finance',
  modeKey: 'financials',
  assistantAction: 'expense_request_create',
  assistantAuditKey: 'financial',
  title: 'Log an expense',
  intro:
    'Files a **pending expense** in Financials → Spending so an approver can release reimbursement. Attach a receipt later in the workspace if needed.',
  fields: [
    {
      id: 'description',
      label: 'What was the expense for?',
      kind: 'text',
      placeholder: 'Catering deposit for spring gala',
    },
    // Entered in dollars, sent as integer cents (`expense_requests.amount`).
    { id: 'amount_cents', label: 'Amount', kind: 'currency', placeholder: '123.45' },
    { id: 'vendor', label: 'Paid to', kind: 'text', placeholder: 'Staples' },
    { id: 'expense_date', label: 'Date', kind: 'date' },
    {
      id: 'category',
      label: 'Category',
      kind: 'select',
      options: [
        { value: 'supplies', label: 'Supplies' },
        { value: 'travel', label: 'Travel' },
        { value: 'food', label: 'Food / catering' },
        { value: 'venue', label: 'Venue / facilities' },
        { value: 'professional_services', label: 'Professional services' },
        { value: 'technology', label: 'Technology' },
        { value: 'other', label: 'Other' },
      ],
    },
    { id: 'notes', label: 'Notes', kind: 'textarea', rows: 2 },
  ],
});
