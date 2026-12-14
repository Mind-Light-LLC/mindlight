import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ReferenceSection } from './ReferenceSection';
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
        params: [
          {
            name: 'status',
            in: 'query',
            type: 'string',
            required: true,
            description: 'Filter by grant status.',
            enum: ['open', 'closed'],
          },
        ],
        curl: 'curl https://api.mindlight.studio/v1/grants',
      },
    ],
  },
];

describe('ReferenceSection', () => {
  it('renders groups, operation cards, parameters, and match count status', () => {
    render(<ReferenceSection groups={GROUPS} query="grants" />);
    expect(screen.getByRole('heading', { name: 'Reference' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 route matches "grants".');
    expect(screen.getByText('string: open | closed')).toBeInTheDocument();
    expect(screen.getByText('required')).toBeInTheDocument();
  });

  it('renders empty-match status when no routes match the query', () => {
    render(<ReferenceSection groups={[]} query="missing" />);
    expect(screen.getByRole('status')).toHaveTextContent('No routes match "missing".');
  });
});
