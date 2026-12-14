import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PhilInlineCitations } from './PhilInlineCitations';
import type { PhilSourceCitation } from '../../runtime/assistant-session/mapEnvelopeHelpers';

const dispatchDashboardTabNavigation = vi.hoisted(() => vi.fn());
vi.mock('../../runtime/philUiActionBus', () => ({ dispatchDashboardTabNavigation }));

const cite = (
  kind: string,
  label: string,
  id: string,
  extra: Record<string, unknown> = {},
): PhilSourceCitation =>
  ({
    citationId: id,
    label,
    sourceClass: 'verified_internal',
    raw: { kind, ...extra },
  }) as unknown as PhilSourceCitation;

/**
 * What this row looked like before: a turn that read four programs rendered
 * four chips all saying "Program", all navigating to the same tab, above a
 * separate line that said "Grounded in your programs". Three restatements of
 * one fact, and not one of them carried the count.
 */
describe('PhilInlineCitations', () => {
  it('renders nothing without citations', () => {
    const { container } = render(<PhilInlineCitations citations={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders one counted chip for a repeated kind, not one chip per citation', () => {
    render(
      <PhilInlineCitations
        citations={[
          cite('program', 'Program', 'c1', { programId: 'p1' }),
          cite('program', 'Program', 'c2', { programId: 'p2' }),
          cite('program', 'Program', 'c3', { programId: 'p3' }),
          cite('program', 'Program', 'c4', { programId: 'p4' }),
        ]}
      />,
    );
    expect(screen.getAllByTestId('phil-citation-pill')).toHaveLength(1);
    expect(screen.getByText('4 programs')).toBeInTheDocument();
  });

  it('keeps a single citation reading exactly as it always did', () => {
    render(
      <PhilInlineCitations
        citations={[cite('opportunity', 'Grant opportunity', 'c1', { opportunityId: 'o1' })]}
      />,
    );
    expect(screen.getByText('Grant opportunity')).toBeInTheDocument();
  });

  it('gives one chip per kind and navigates each to its own tab', async () => {
    const user = userEvent.setup();
    render(
      <PhilInlineCitations
        citations={[
          cite('program', 'Program', 'c1', { programId: 'p1' }),
          cite('program', 'Program', 'c2', { programId: 'p2' }),
          cite('opportunity', 'Grant opportunity', 'c3', { opportunityId: 'o1' }),
        ]}
      />,
    );
    const pills = screen.getAllByTestId('phil-citation-pill');
    expect(pills).toHaveLength(2);

    await user.click(screen.getByText('2 programs'));
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith('programs', 'Open 2 programs');
    await user.click(screen.getByText('Grant opportunity'));
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith('grants', 'Open Grant opportunity');
  });

  /**
   * The row reads "From" and then the records, each pill dotted in the colour
   * of the workspace area its record lives in (the 2026-11-13 mockup). A source
   * outside the workspace keeps its source-class dot.
   */
  it('leads with "From" and dots each record in its workspace colour', () => {
    const { container } = render(
      <PhilInlineCitations
        citations={[
          cite('program', 'Program', 'c1', { programId: 'p1' }),
          cite('donation', 'Donation', 'c2', { donationId: 'd1' }),
          cite('chunk', 'Knowledge source', 'c3', { chunkId: 'k1', score: 0.9 }),
        ]}
      />,
    );
    const row = screen.getByTestId('phil-inline-citations');
    expect(row).toHaveAttribute('aria-label', 'Sources');
    expect(row.firstElementChild).toHaveTextContent('From');
    const dots = screen
      .getAllByTestId('phil-citation-pill')
      .map((pill) => pill.querySelector('[data-tone]')?.getAttribute('data-tone') ?? null);
    expect(dots).toEqual(['#059669', '#db2777', null]);
    // The shield and the retired standalone line are gone.
    expect(container.querySelector('svg')).toBeNull();
    expect(container.textContent).not.toContain('Grounded in');
  });

  it('names the record rather than repeating "Source"', () => {
    render(
      <PhilInlineCitations
        citations={[
          cite('aggregate', 'Source', 'c1', { read: 'get_giving_summary' }),
          cite('fund', 'Source', 'c2', { fundId: 'f1' }),
        ]}
      />,
    );
    expect(screen.getByText('Giving summary')).toBeInTheDocument();
    expect(screen.getByText('Fund')).toBeInTheDocument();
    expect(screen.queryByText('Source')).toBeNull();
  });

  it('renders a kind with no dashboard tab as a non-interactive chip', () => {
    render(
      <PhilInlineCitations
        citations={[
          cite('chunk', 'Knowledge source', 'c1', { chunkId: 'k1', score: 0.9 }),
          cite('chunk', 'Knowledge source', 'c2', { chunkId: 'k2', score: 0.8 }),
        ]}
      />,
    );
    const button = screen.getByText('2 knowledge sources').closest('button');
    expect(button).toBeDisabled();
  });

  it('keeps distinct external web citations as individual clickable pills that open their URL', async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <PhilInlineCitations
        citations={[
          {
            citationId: 'w1',
            label: 'IRS Exempt Organizations',
            url: 'https://www.irs.gov/charities-non-profits',
            sourceClass: 'structured_public',
            raw: { kind: 'web', url: 'https://www.irs.gov/charities-non-profits' },
          } as unknown as PhilSourceCitation,
          {
            citationId: 'w2',
            label: 'California Registry of Charitable Trusts',
            url: 'https://oag.ca.gov/charities',
            sourceClass: 'structured_public',
            raw: { kind: 'web', url: 'https://oag.ca.gov/charities' },
          } as unknown as PhilSourceCitation,
        ]}
      />,
    );
    const pills = screen.getAllByTestId('phil-citation-pill');
    expect(pills).toHaveLength(2);
    const btn1 = pills[0].querySelector('button')!;
    const btn2 = pills[1].querySelector('button')!;
    expect(btn1).not.toBeDisabled();
    expect(btn2).not.toBeDisabled();
    await user.click(btn1);
    expect(openSpy).toHaveBeenCalledWith(
      'https://www.irs.gov/charities-non-profits',
      '_blank',
      'noopener,noreferrer',
    );
    openSpy.mockRestore();
  });
});
