import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { DataListHeader } from './DataListHeader';
import { DataListPager } from './DataListPager';
import { useDataList } from './useDataList';
import type { DataListColumn } from './dataListModel';

interface Row {
  name: string;
  total: number | null;
}

const columns: DataListColumn<Row, 'name' | 'total' | 'note'>[] = [
  { key: 'name', label: 'Name', sortValue: (r) => r.name },
  { key: 'total', label: 'Total', align: 'right', sortValue: (r) => r.total, defaultDir: 'desc' },
  { key: 'note', label: 'Note' },
];

describe('DataListHeader', () => {
  it('exposes sort state through aria-sort and only sortable columns as buttons', () => {
    render(
      <DataListHeader
        columns={columns}
        sort={{ by: 'total', dir: 'desc' }}
        onToggleSort={() => {}}
      />,
    );
    const headers = screen.getAllByRole('columnheader');
    expect(headers[0]).toHaveAttribute('aria-sort', 'none');
    expect(headers[1]).toHaveAttribute('aria-sort', 'descending');
    expect(headers[2]).not.toHaveAttribute('aria-sort');
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('reports the clicked column', async () => {
    const onToggleSort = vi.fn();
    const user = userEvent.setup();
    render(
      <DataListHeader
        columns={columns}
        sort={{ by: null, dir: 'asc' }}
        onToggleSort={onToggleSort}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Total' }));
    expect(onToggleSort).toHaveBeenCalledWith('total');
  });
});

describe('DataListPager', () => {
  it('disables the edge buttons and announces the page', () => {
    render(
      <DataListPager
        page={0}
        totalPages={3}
        rangeStart={1}
        rangeEnd={25}
        total={62}
        onPrev={() => {}}
        onNext={() => {}}
        noun="donors"
      />,
    );
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled();
    expect(screen.getByText('Showing 1 to 25 of 62 donors')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
  });
});

function Harness({ rows }: { rows: Row[] }) {
  const list = useDataList({
    rows,
    columns,
    pageSize: 2,
    initialSort: { by: 'name', dir: 'asc' },
    searchText: (r) => r.name,
  });
  return (
    <div>
      <input
        aria-label="Search"
        value={list.query}
        onChange={(e) => list.setQuery(e.target.value)}
      />
      <DataListHeader columns={columns} sort={list.sort} onToggleSort={list.onToggleSort} />
      <ul>
        {list.rows.map((r) => (
          <li key={r.name}>{r.name}</li>
        ))}
      </ul>
      <DataListPager {...list} />
    </div>
  );
}

describe('useDataList', () => {
  const rows: Row[] = [
    { name: 'Dana', total: 500 },
    { name: 'alan', total: null },
    { name: 'Chen', total: 1200 },
    { name: 'Beatriz', total: 500 },
  ];

  it('searches, sorts, pages, and snaps to the first page when the sort changes', async () => {
    const user = userEvent.setup();
    render(<Harness rows={rows} />);
    const names = () => screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(names()).toEqual(['alan', 'Beatriz']);
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(names()).toEqual(['Chen', 'Dana']);
    await user.click(screen.getByRole('button', { name: 'Total' }));
    expect(names()).toEqual(['Chen', 'Dana']);
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Search'), 'an');
    expect(names()).toEqual(['Dana', 'alan']);
    expect(screen.getByText('Showing 1 to 2 of 2')).toBeInTheDocument();
  });
});
