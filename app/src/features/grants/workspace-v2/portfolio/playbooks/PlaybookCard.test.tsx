import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PhilGrantPlaybookRow } from '@api';
import PlaybookCard from './PlaybookCard';

const guideBody =
  'Published introduction.\n\n1. Decompose before drafting. Read the NOFO.\n\n6. Budget. Cost every activity.';

function playbook(overrides: Partial<PhilGrantPlaybookRow> = {}): PhilGrantPlaybookRow {
  return {
    id: 'guide-a',
    slug: 'grant-writing',
    version: 3,
    title: 'Grant writing guidance',
    body: guideBody,
    is_active: true,
    created_by: null,
    created_at: '2026-06-25T00:00:00.000Z',
    updated_at: '2026-06-25T00:00:00.000Z',
    ...overrides,
  };
}

describe('PlaybookCard', () => {
  it('renders the title and version in the header', () => {
    render(<PlaybookCard playbook={playbook()} />);
    expect(screen.getByTestId('playbook-card')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Grant writing guidance' })).toBeVisible();
    expect(screen.getByText('Version 3')).toBeVisible();
  });

  it('renders chapters and a collapsible complete source for the grant-writing guide', () => {
    render(<PlaybookCard playbook={playbook()} />);
    expect(screen.getAllByRole('tab')).toHaveLength(6);
    expect(screen.getByText('Published introduction.')).toBeVisible();
    const summary = screen.getByText('Read the complete source');
    expect(summary.closest('details')).not.toHaveAttribute('open');
    fireEvent.click(summary);
    expect(screen.getByText('grant-writing · Version 3')).toBeVisible();
    expect(
      screen.getByText(
        (_, element) => element?.tagName === 'PRE' && element.textContent === guideBody,
      ),
    ).toBeVisible();
  });

  it('falls back to the plain body for a playbook that is not the grant-writing guide', () => {
    render(
      <PlaybookCard
        playbook={playbook({
          slug: 'board-reporting',
          title: 'Board reporting',
          body: 'Plain body.',
        })}
      />,
    );
    expect(screen.getByText('Plain body.')).toBeVisible();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('Read the complete source')).toBeNull();
  });

  it('falls back to the plain body when no section heading is recognized', () => {
    const body = 'Intro only.\n\n1. Unknown heading. Some text.';
    render(<PlaybookCard playbook={playbook({ body })} />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('Read the complete source')).toBeNull();
    expect(
      screen.getByText((_, element) => element?.tagName === 'P' && element.textContent === body),
    ).toBeVisible();
  });
});
