import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GivingReceiptsSection } from './GivingReceiptsSection';
import { readGivingOrgInfo } from './givingModel';

const renderFor = (org: Record<string, unknown>) =>
  render(<GivingReceiptsSection info={readGivingOrgInfo(org)} />);

const READY_ORG = {
  id: 'np-1',
  name: 'River Valley Food Bank',
  ein: '12-3456789',
  mailing_address: '123 Main St, Oakland, CA 94607',
  irs_subsection: '03',
  stripe_account_id: 'acct_123',
  charges_enabled: true,
  allow_donations: true,
};

describe('GivingReceiptsSection', () => {
  // The whole point of the rewrite: these two strings were the panel's claim
  // about itself, and both were wrong. Neither may come back.
  it('makes no "coming soon" or "not wired up" claim', () => {
    const { container } = renderFor(READY_ORG);
    expect(container.textContent).not.toMatch(/coming soon/i);
    expect(container.textContent).not.toMatch(/not wired up/i);
  });

  it('shows the org as the sender name and the verified domain as the address', () => {
    renderFor(READY_ORG);
    // Twice: once as the sender display-name, once as the acknowledgment field.
    expect(screen.getAllByText('River Valley Food Bank')).toHaveLength(2);
    expect(screen.getByText('noreply@mindlight.studio')).toBeInTheDocument();
    expect(screen.getByText('support@mindlight.studio')).toBeInTheDocument();
  });

  it('reports confirmations as sending only when payouts are live and donations on', () => {
    renderFor(READY_ORG);
    expect(screen.getByText('Sending')).toBeInTheDocument();
  });

  it('reports not sending when donations are switched off', () => {
    renderFor({ ...READY_ORG, allow_donations: false });
    expect(screen.getByText('Not sending')).toBeInTheDocument();
    expect(screen.queryByText('Sending')).not.toBeInTheDocument();
  });

  it('names each missing acknowledgment field instead of a generic stub', () => {
    const { container } = renderFor({ ...READY_ORG, ein: null, mailing_address: null });
    expect(screen.getByText('2 receipt details missing')).toBeInTheDocument();
    expect(screen.getAllByText('Not on file')).toHaveLength(2);
    expect(container.textContent).toContain('substantiate the gift without your EIN');
  });

  it('singularises the missing count for exactly one gap', () => {
    renderFor({ ...READY_ORG, ein: null });
    expect(screen.getByText('1 receipt detail missing')).toBeInTheDocument();
  });

  it('confirms the details are on file when the record is complete', () => {
    renderFor(READY_ORG);
    expect(screen.getByText('Your receipt details are on file')).toBeInTheDocument();
  });

  // Honest framing: absence of a subsection is not evidence the org is not
  // exempt, so the copy says unconfirmed rather than ineligible.
  it('says the 501(c)(3) status is unconfirmed rather than absent', () => {
    const { container } = renderFor({ ...READY_ORG, irs_subsection: null });
    expect(container.textContent).toContain('no confirmed 501(c)(3) classification');
    expect(container.textContent).not.toMatch(/is not a 501/i);
  });

  it('states plainly that the confirmation email is not a tax receipt', () => {
    const { container } = renderFor(READY_ORG);
    expect(container.textContent).toContain('is not a tax receipt');
  });

  // T085 asked for automated tax receipts. The platform does not issue them and
  // will not, so the panel answers the question instead of leaving the silence
  // a "coming soon" row used to fill. See TAX_RECEIPT_ISSUANCE_NOTE.
  it('says outright that the platform does not issue tax receipts for the org', () => {
    const { container } = renderFor(READY_ORG);
    expect(container.textContent).toContain('does not issue or send tax receipts');
    expect(container.textContent).toMatch(/recipient of record/i);
  });

  // Regression: this row claimed a download that does not exist. TaxDocuments
  // is the only receipt-download surface in the app and it is donor-only, so a
  // nonprofit admin reading this had no such button anywhere.
  it('promises no receipt download, because no org-facing one exists', () => {
    const { container } = renderFor(READY_ORG);
    expect(container.textContent).not.toMatch(/download/i);
    expect(container.textContent).toContain('An acknowledgment you write can carry');
  });
});
