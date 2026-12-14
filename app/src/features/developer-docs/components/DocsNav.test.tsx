import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DocsNav } from './DocsNav';
import type { ApiReferenceGroup } from '../referenceTypes';

const GROUPS: ApiReferenceGroup[] = [
  {
    tag: 'Grants',
    operations: [
      {
        id: 'list-grants',
        method: 'GET',
        path: '/v1/grants',
        tag: 'Grants',
        summary: 'List grants',
        description: 'Returns open grants.',
        scope: 'mcp:read',
        params: [],
        curl: 'curl https://api.mindlight.studio/v1/grants',
      },
    ],
  },
];

describe('DocsNav', () => {
  it('renders open navigation in wide mode and forwards search changes', () => {
    const onQueryChange = vi.fn();
    render(<DocsNav groups={GROUPS} query="" onQueryChange={onQueryChange} wide />);

    expect(screen.getByRole('link', { name: 'List grants' })).toHaveAttribute(
      'href',
      '#list-grants',
    );
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'grants' } });
    expect(onQueryChange).toHaveBeenCalledWith('grants');
  });

  it('collapses behind a Contents toggle in narrow mode', () => {
    render(<DocsNav groups={GROUPS} query="" onQueryChange={vi.fn()} wide={false} />);
    expect(screen.queryByRole('link', { name: 'List grants' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Contents' }));
    expect(screen.getByRole('link', { name: 'List grants' })).toBeInTheDocument();
  });
});
