import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  renderLandingLegalMarkdown,
  type LandingLegalMarkdownClasses,
} from './landingLegalMarkdown';

const CLASSES: LandingLegalMarkdownClasses = {
  h2: 'h2-cls',
  h3: 'h3-cls',
  paragraph: 'p-cls',
  list: 'ul-cls',
  listItem: 'li-cls',
  bold: 'b-cls',
  code: 'code-cls',
  link: 'a-cls',
  divider: 'hr-cls',
};

describe('renderLandingLegalMarkdown', () => {
  it('renders headings, lists, inline code, bold text, external links, and in-page legal tab links', () => {
    const onSelectTab = vi.fn();
    const md = [
      '# Ignored Top Heading',
      '## 1. Governance',
      '### Scope',
      'Uses **Row-Level Security** via `SECURITY DEFINER` helpers.',
      '- See [Privacy Policy](/privacy-policy) and [Terms](/terms)',
      '- See [Data Sources](/our-data) or [IRS](https://www.irs.gov)',
      '---',
      'Questions: [SMS Disclosures](/sms).',
    ].join('\n');

    render(
      <MemoryRouter>
        <div>{renderLandingLegalMarkdown(md, CLASSES, onSelectTab)}</div>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: '1. Governance' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Scope' })).toBeInTheDocument();
    expect(screen.getByText('Row-Level Security').tagName).toBe('STRONG');
    expect(screen.getByText('SECURITY DEFINER').tagName).toBe('CODE');

    const privacyLink = screen.getByRole('link', { name: 'Privacy Policy' });
    expect(privacyLink).toHaveAttribute('href', '/?legal=privacy');
    fireEvent.click(privacyLink);
    expect(onSelectTab).toHaveBeenCalledWith('privacy');

    fireEvent.click(screen.getByRole('link', { name: 'Terms' }));
    expect(onSelectTab).toHaveBeenCalledWith('terms');

    fireEvent.click(screen.getByRole('link', { name: 'SMS Disclosures' }));
    expect(onSelectTab).toHaveBeenCalledWith('legal');

    expect(screen.getByRole('link', { name: 'Data Sources' })).toHaveAttribute('href', '/our-data');
    expect(screen.getByRole('link', { name: 'IRS' })).toHaveAttribute('target', '_blank');
  });
});
