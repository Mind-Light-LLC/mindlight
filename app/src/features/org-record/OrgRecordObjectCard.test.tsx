import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { i18n } from '@/i18n';
import { OrgRecordObjectCard } from './OrgRecordObjectCard';
import type { OrgRecordObject } from './types';

vi.mock('@features/phil', () => ({
  DASHBOARD_TAB_ACCENTS: {
    home: '#D4AF37',
    programs: '#059669',
    grants: '#9B59B6',
    financials: '#10B981',
  },
}));

const gapMoney: OrgRecordObject = {
  id: 'money',
  state: 'gap',
  sourceKind: 'gap',
  ctaTarget: 'financials',
};

const loadedPrograms: OrgRecordObject = {
  id: 'programs',
  state: 'loaded',
  sourceKind: 'provided',
  ctaTarget: null,
};

const emptyPrograms: OrgRecordObject = {
  id: 'programs',
  state: 'empty',
  sourceKind: 'empty',
  ctaTarget: null,
};

describe('OrgRecordObjectCard', () => {
  it('shows a CTA only on a gap and fires the named intake', async () => {
    await i18n.changeLanguage('en');
    const onActivateGap = vi.fn();
    render(<OrgRecordObjectCard object={gapMoney} onActivateGap={onActivateGap} />);
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.queryByText('$0')).toBeNull();
    fireEvent.click(screen.getByTestId('org-record-money'));
    expect(onActivateGap).toHaveBeenCalledWith('financials');
  });

  it('renders a loaded object as a static card with no CTA', async () => {
    await i18n.changeLanguage('en');
    render(<OrgRecordObjectCard object={loadedPrograms} onActivateGap={vi.fn()} />);
    const card = screen.getByTestId('org-record-programs');
    expect(card.tagName).toBe('DIV');
    expect(card).toHaveAttribute('data-gap', 'false');
    expect(screen.queryByText('Confirm or correct')).toBeNull();
  });

  it('renders an empty programs object without a CTA and without "you have no programs"', async () => {
    await i18n.changeLanguage('en');
    render(<OrgRecordObjectCard object={emptyPrograms} onActivateGap={vi.fn()} />);
    expect(screen.getByTestId('org-record-programs')).toHaveAttribute('data-gap', 'false');
    expect(screen.queryByText('Confirm or correct')).toBeNull();
    expect(screen.queryByText(/you have no programs/i)).toBeNull();
  });
});
