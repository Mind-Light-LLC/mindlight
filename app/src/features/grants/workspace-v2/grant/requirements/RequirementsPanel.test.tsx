import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ExtractedRequirement } from '@api';
import { RequirementsPanel } from './RequirementsPanel';

/**
 * The panel groups rows by kind into five labelled groups, shows a group header only
 * for present kinds, renders a CitationChip for a cited row and none for an un-cited
 * one, and shows the honest empty state when the hook returns []. It never fabricates
 * rows. The layout is 360px-safe (no fixed widths that overflow; labels wrap).
 */

const listMock = vi.fn();

vi.mock('../../hooks/useGrantRequirements', () => ({
  useGrantRequirements: () => listMock(),
}));

function row(overrides: Partial<ExtractedRequirement> = {}): ExtractedRequirement {
  return {
    id: 'r1',
    applicationId: 'app1',
    kind: 'deadline',
    label: 'Application deadline',
    value: '2026-08-01',
    citation: null,
    confidence: null,
    source: 'nofo-parser',
    modelVersion: null,
    orderIndex: 0,
    createdAt: '2026-07-01T00:00:00Z',
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('RequirementsPanel', () => {
  it('shows the honest empty state when there are no rows', () => {
    listMock.mockReturnValue({ requirements: [], loading: false, error: null, refetch: vi.fn() });
    render(<RequirementsPanel applicationId="app1" />);
    expect(screen.getByTestId('requirements-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('requirements-panel')).not.toBeInTheDocument();
  });

  it('shows a loading state', () => {
    listMock.mockReturnValue({ requirements: [], loading: true, error: null, refetch: vi.fn() });
    render(<RequirementsPanel applicationId="app1" />);
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('renders only the group headers for present kinds', () => {
    listMock.mockReturnValue({
      requirements: [
        row({ id: 'r1', kind: 'deadline', label: 'Application deadline' }),
        row({ id: 'r2', kind: 'eligibility', label: 'Must be a 501c3', value: null }),
      ],
      loading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<RequirementsPanel applicationId="app1" />);
    expect(screen.getByRole('heading', { name: 'Timeline and funding' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Eligibility' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Required sections' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Review criteria' })).not.toBeInTheDocument();
  });

  it('renders a CitationChip for a cited row and none for an un-cited row', () => {
    listMock.mockReturnValue({
      requirements: [
        row({
          id: 'r1',
          kind: 'eligibility',
          label: 'Must be a 501c3',
          value: null,
          citation: { docId: 'nofo', page: 'p2', snippet: 'Applicants must be tax-exempt.' },
        }),
        row({ id: 'r2', kind: 'eligibility', label: 'Operate in-state', value: null }),
      ],
      loading: false,
      error: null,
      refetch: vi.fn(),
    });
    render(<RequirementsPanel applicationId="app1" />);
    const chips = screen.getAllByTestId('citation-chip');
    expect(chips).toHaveLength(1);
  });
});
