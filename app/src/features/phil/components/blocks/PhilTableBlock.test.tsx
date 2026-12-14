import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilTableBlock } from './PhilTableBlock';
import type { PhilTableBlock as PhilTableBlockData } from '@/types/philEnvelope';

describe('PhilTableBlock', () => {
  it('renders a semantic table with column headers and the right row/cell counts', () => {
    const block: PhilTableBlockData = {
      kind: 'table',
      caption: 'Programs by reach',
      columns: ['Program', 'People'],
      rows: [
        ['After School', '120'],
        ['Mentoring', '64'],
      ],
    };
    render(<PhilTableBlock block={block} />);
    const table = screen.getByRole('table');
    expect(table).toBeInTheDocument();
    const columnHeaders = within(table).getAllByRole('columnheader');
    expect(columnHeaders).toHaveLength(2);
    expect(columnHeaders[0]).toHaveAttribute('scope', 'col');
    // 1 header row + 2 body rows.
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByText('After School')).toBeInTheDocument();
    expect(within(table).getByText('Programs by reach')).toBeInTheDocument();
  });

  it('normalizes a ragged row to the column count (no out-of-bounds cell)', () => {
    const block: PhilTableBlockData = {
      kind: 'table',
      columns: ['A', 'B', 'C'],
      rows: [['only one']],
    };
    render(<PhilTableBlock block={block} />);
    const table = screen.getByRole('table');
    const bodyRow = within(table).getAllByRole('row')[1];
    // 3 columns -> exactly 3 cells, padded.
    expect(within(bodyRow).getAllByRole('cell')).toHaveLength(3);
  });

  it('hides block.citations by default and renders them when showCitations is true', () => {
    const block: PhilTableBlockData = {
      kind: 'table',
      columns: ['Program'],
      rows: [['After School']],
      citations: [{ kind: 'program', programId: 'p1', sourceClass: 'verified_internal' }],
    };
    const { rerender } = render(<PhilTableBlock block={block} />);
    expect(screen.queryByTestId('phil-block-citations')).toBeNull();
    expect(screen.queryByTestId('phil-citation-pill')).toBeNull();

    rerender(<PhilTableBlock block={block} showCitations />);
    expect(screen.getByTestId('phil-block-citations')).toBeInTheDocument();
    expect(screen.getByTestId('phil-citation-pill')).toBeInTheDocument();
  });

  it('renders markdown emphasis in a cell instead of printing the asterisks', () => {
    // The production defect this fixes: the model writes markdown, and a raw-string
    // cell showed `**California Community Foundation**` verbatim to the user.
    const block: PhilTableBlockData = {
      kind: 'table',
      columns: ['Funder', 'Why it fits'],
      rows: [['**California Community Foundation**', 'Youth development in LA County']],
    };
    render(<PhilTableBlock block={block} />);
    const table = screen.getByRole('table');
    expect(table.textContent).not.toContain('**');
    expect(within(table).getByText('California Community Foundation').tagName).toBe('STRONG');
  });

  it('renders a markdown link in a cell as a real anchor', () => {
    // Why this matters here specifically: the live grant scan returns an application
    // url per row, and the whole point of a row is being able to go open it.
    const block: PhilTableBlockData = {
      kind: 'table',
      columns: ['Opportunity'],
      rows: [['[Youth Grant](https://example.org/apply)']],
    };
    render(<PhilTableBlock block={block} />);
    const link = within(screen.getByRole('table')).getByRole('link', { name: 'Youth Grant' });
    expect(link).toHaveAttribute('href', 'https://example.org/apply');
  });

  it('renders emphasis in a column header and in the caption', () => {
    const block: PhilTableBlockData = {
      kind: 'table',
      caption: 'Ranked by **fit**',
      columns: ['**Funder**'],
      rows: [['Rose Hills']],
    };
    render(<PhilTableBlock block={block} />);
    const table = screen.getByRole('table');
    expect(table.textContent).not.toContain('**');
    expect(within(table).getByText('Funder').tagName).toBe('STRONG');
    expect(within(table).getByText('fit').tagName).toBe('STRONG');
  });

  it('a plain cell is unchanged and an empty cell stays an empty cell', () => {
    // The padding contract above must survive the renderText change: renderText('')
    // returns null, and a null child is an empty <td>, not a missing one.
    const block: PhilTableBlockData = {
      kind: 'table',
      columns: ['A', 'B'],
      rows: [['plain text', '']],
    };
    render(<PhilTableBlock block={block} />);
    const bodyRow = within(screen.getByRole('table')).getAllByRole('row')[1];
    const cells = within(bodyRow).getAllByRole('cell');
    expect(cells).toHaveLength(2);
    expect(cells[0].textContent).toBe('plain text');
    expect(cells[1].textContent).toBe('');
  });

  it('does not execute script markup smuggled into a cell', () => {
    // renderText sanitizes with DOMPurify on a closed tag allowlist. Cells are model
    // output, so this is pinned rather than assumed.
    const block: PhilTableBlockData = {
      kind: 'table',
      columns: ['A'],
      rows: [['<script>window.__pwned = 1</script>safe']],
    };
    render(<PhilTableBlock block={block} />);
    const table = screen.getByRole('table');
    expect(table.querySelector('script')).toBeNull();
    expect(table.textContent).toContain('safe');
  });

  it('stays neutral for generic tables, infers domain accent + icon tile, and respects explicit accent', () => {
    const { rerender } = render(
      <PhilTableBlock
        block={{
          kind: 'table',
          columns: ['Item', 'Notes'],
          rows: [['Alpha', 'Ready']],
        }}
      />,
    );
    const neutralEl = screen.getByTestId('phil-block-table');
    expect(neutralEl).not.toHaveAttribute('data-accent');
    expect(neutralEl.className).toBe('');
    expect(screen.queryByTestId('phil-table-domain-icon')).toBeNull();

    rerender(
      <PhilTableBlock
        block={{
          kind: 'table',
          columns: ['Fund', 'Balance'],
          rows: [['General', '$50,000']],
        }}
      />,
    );
    const financeEl = screen.getByTestId('phil-block-table');
    expect(financeEl).toHaveAttribute('data-accent', 'financials');
    expect(financeEl.className).not.toBe('');
    expect(financeEl.style.getPropertyValue('--phil-block-accent')).toBe('#22c55e');
    expect(screen.getByTestId('phil-table-domain-icon')).toHaveAttribute(
      'data-pillar',
      'financials',
    );

    rerender(
      <PhilTableBlock
        block={{
          kind: 'table',
          caption: 'Active grant deadlines',
          columns: ['Funder', 'Due'],
          rows: [['Weingart', 'May 15']],
        }}
      />,
    );
    expect(screen.getByTestId('phil-block-table')).toHaveAttribute('data-accent', 'grants');
    expect(screen.getByTestId('phil-table-domain-icon')).toHaveAttribute('data-pillar', 'grants');

    rerender(
      <PhilTableBlock
        block={{
          kind: 'table',
          caption: 'IRS Form 990 compliance',
          columns: ['Filing', 'Status'],
          rows: [['Form 990', 'Submitted']],
        }}
      />,
    );
    expect(screen.getByTestId('phil-block-table')).toHaveAttribute('data-accent', 'compliance');
    expect(screen.getByTestId('phil-table-domain-icon')).toHaveAttribute(
      'data-pillar',
      'compliance',
    );

    rerender(
      <PhilTableBlock
        block={{
          kind: 'table',
          columns: ['Donor', 'Total'],
          rows: [['Jane Doe', '$5,000']],
          accent: 'donors',
        }}
      />,
    );
    expect(screen.getByTestId('phil-block-table')).toHaveAttribute('data-accent', 'donors');
    expect(screen.getByTestId('phil-table-domain-icon')).toHaveAttribute('data-pillar', 'donors');
  });

  it('always renders a clean fallback caption when caption and title are missing or blank', () => {
    const { rerender } = render(
      <PhilTableBlock
        block={{
          kind: 'table',
          caption: '   ',
          columns: ['Grant', 'Deadline'],
          rows: [['Youth Fund', 'May 15']],
        }}
      />,
    );
    expect(within(screen.getByRole('table')).getByText('Grant and Deadline').tagName).toBe(
      'CAPTION',
    );

    rerender(
      <PhilTableBlock
        block={{
          kind: 'table',
          title: 'Active grant deadlines',
          columns: ['Grant', 'Deadline'],
          rows: [['Youth Fund', 'May 15']],
        }}
      />,
    );
    expect(within(screen.getByRole('table')).getByText('Active grant deadlines').tagName).toBe(
      'CAPTION',
    );

    rerender(
      <PhilTableBlock
        block={{
          kind: 'table',
          columns: ['A', 'B'],
          rows: [['1', '2']],
        }}
      />,
    );
    expect(within(screen.getByRole('table')).getByText('Summary table').tagName).toBe('CAPTION');
  });

  it('renders a headerless 2-column prose bullet list as a bullet list instead of a Summary table', () => {
    const block: PhilTableBlockData = {
      kind: 'table',
      columns: ['', ''],
      rows: [
        ['QuickBooks Online', 'Syncs accounting transactions and balances.'],
        ['Salesforce NPSP', 'Tracks donor households and gifts.'],
        ['Plaid', 'Connects bank accounts for reconciliation.'],
      ],
    };
    const { container } = render(<PhilTableBlock block={block} />);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('Summary table')).toBeNull();
    const items = container.querySelectorAll('ul > li');
    expect(items).toHaveLength(3);
    expect(items[0].querySelector('strong')?.textContent).toBe('QuickBooks Online');
    expect(items[1].textContent).toContain('Tracks donor households and gifts.');
    expect(items[2].querySelector('strong')?.textContent).toBe('Plaid');
  });
});
