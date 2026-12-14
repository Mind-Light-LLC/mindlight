import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EveryOrgDonateCard } from './IMessageAppsShowcase';

describe('IMessageAppsShowcase', () => {
  it('renders the native iOS LPLinkView Every.org card and confirms receipt on tap', () => {
    render(<EveryOrgDonateCard />);
    const card = screen.getByTestId('every-org-imessage-card');
    expect(card).toBeInTheDocument();
    expect(screen.getByText('every.org')).toBeInTheDocument();

    fireEvent.click(card);
    expect(screen.getByText(/Receipt & Apple Wallet pass sent/i)).toBeInTheDocument();
  });
});
