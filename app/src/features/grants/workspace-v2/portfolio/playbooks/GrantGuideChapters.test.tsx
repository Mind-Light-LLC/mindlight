import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import GrantGuideChapters from './GrantGuideChapters';
import type { GrantGuide, GuideSection } from './grantGuideModel';

function section(number: string, title: string, text: string): GuideSection {
  return { number, title, text, original: `${number}. ${title}. ${text}` };
}

function guide(overrides: Partial<GrantGuide> = {}): GrantGuide {
  const programDesign = section('5', 'Program design', 'Measure outcomes.');
  return {
    introduction: 'Published introduction.',
    sections: {
      fit: [section('1', 'Decompose before drafting', 'Read the NOFO.')],
      need: [section('4', 'Needs statement', 'Use community records.')],
      approach: [programDesign],
      results: [programDesign],
      budget: [section('6', 'Budget', 'Cost every activity.')],
      review: [],
    },
    additional: [],
    ...overrides,
  };
}

describe('GrantGuideChapters', () => {
  it('renders the introduction, six chapter tabs, and opens on Fit', () => {
    render(<GrantGuideChapters guide={guide()} />);
    expect(screen.getByText('Published introduction.')).toBeVisible();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      '01Fit',
      '02Need',
      '03Approach',
      '04Results',
      '05Budget',
      '06Review',
    ]);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveAttribute('tabindex', '0');
    expect(tabs[1]).toHaveAttribute('tabindex', '-1');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tabs[0].id);
    expect(
      within(panel).getByRole('heading', { name: 'Is this the right opportunity?' }),
    ).toBeVisible();
    expect(within(panel).getByText('Source §1')).toBeVisible();
    expect(within(panel).getByText('Read the NOFO.')).toBeVisible();
  });

  it('omits the introduction when the guide has none', () => {
    render(<GrantGuideChapters guide={guide({ introduction: '' })} />);
    expect(screen.queryByText('Published introduction.')).toBeNull();
  });

  it('switches the panel when a chapter tab is clicked', () => {
    render(<GrantGuideChapters guide={guide()} />);
    const budget = screen.getByRole('tab', { name: /Budget/ });
    fireEvent.click(budget);
    expect(budget).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Fit/ })).toHaveAttribute('aria-selected', 'false');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', budget.id);
    expect(within(panel).getByRole('heading', { name: 'What will it cost?' })).toBeVisible();
    expect(within(panel).getByText('Cost every activity.')).toBeVisible();
    expect(within(panel).queryByText('Read the NOFO.')).toBeNull();
  });

  it('shows an empty-chapter note when a chapter has no sections', () => {
    render(<GrantGuideChapters guide={guide()} />);
    fireEvent.click(screen.getByRole('tab', { name: /Review/ }));
    expect(
      within(screen.getByRole('tabpanel')).getByText(/This source has no separate guidance/),
    ).toBeVisible();
  });

  it('moves focus and selection with arrow keys, wrapping, Home and End', () => {
    render(<GrantGuideChapters guide={guide()} />);
    const fit = screen.getByRole('tab', { name: /Fit/ });
    fit.focus();
    fireEvent.keyDown(fit, { key: 'ArrowLeft' });
    const review = screen.getByRole('tab', { name: /Review/ });
    expect(review).toHaveFocus();
    expect(review).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(review, { key: 'ArrowRight' });
    expect(fit).toHaveFocus();
    fireEvent.keyDown(fit, { key: 'End' });
    expect(review).toHaveFocus();
    fireEvent.keyDown(review, { key: 'Home' });
    expect(fit).toHaveFocus();
    fireEvent.keyDown(fit, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: /Need/ })).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'What does your community need?' })).toBeVisible();
  });

  it('ignores keys that are not navigation keys', () => {
    render(<GrantGuideChapters guide={guide()} />);
    const fit = screen.getByRole('tab', { name: /Fit/ });
    fit.focus();
    fireEvent.keyDown(fit, { key: 'Enter' });
    expect(fit).toHaveFocus();
    expect(fit).toHaveAttribute('aria-selected', 'true');
  });

  it('shows the program design chain only when results carry Program design', () => {
    const { unmount } = render(<GrantGuideChapters guide={guide()} />);
    const aside = screen.getByRole('complementary', { name: 'About this guidance' });
    expect(within(aside).getByText('Start with the funder.')).toBeVisible();
    const chain = within(aside).getByRole('list', { name: 'Program design logic chain' });
    expect(
      within(chain)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Need', 'Activities', 'Outputs', 'Outcomes']);
    expect(within(aside).getByText('Program design · Source §5')).toBeVisible();
    unmount();

    const base = guide();
    render(<GrantGuideChapters guide={{ ...base, sections: { ...base.sections, results: [] } }} />);
    expect(screen.queryByRole('list', { name: 'Program design logic chain' })).toBeNull();
    expect(screen.queryByText('Connect the story.')).toBeNull();
  });

  it('lists additional guidance in a collapsible block only when present', () => {
    const { unmount } = render(<GrantGuideChapters guide={guide()} />);
    expect(screen.queryByText(/Additional guidance from this source/)).toBeNull();
    unmount();

    render(
      <GrantGuideChapters
        guide={guide({ additional: ['10. New guidance. Keep this.', 'Closing note.'] })}
      />,
    );
    const summary = screen.getByText('Additional guidance from this source (2)');
    const details = summary.closest('details');
    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute('open');
    fireEvent.click(summary);
    expect(screen.getByText('10. New guidance. Keep this.')).toBeInTheDocument();
    expect(screen.getByText('Closing note.')).toBeInTheDocument();
  });
});
