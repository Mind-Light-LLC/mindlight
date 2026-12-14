import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('@features/phil', async () => {
  const navigation = await vi.importActual<Record<string, unknown>>('../../phil/shell/navigation');
  return navigation;
});

import { AuditRow } from './AuditRow';
import type { OrgActivityRow } from '@api';

function makeRow(overrides: Partial<OrgActivityRow>): OrgActivityRow {
  return {
    id: 'row-1',
    source: 'audit',
    occurredAt: '2026-07-01T15:30:00Z',
    actionName: 'grant_submit',
    targetType: null,
    targetId: null,
    status: null,
    capabilityKey: null,
    actor: null,
    isAgent: false,
    ...overrides,
  };
}

describe('AuditRow', () => {
  it('renders the contributor avatar, summary, and timestamp', () => {
    render(
      <AuditRow
        row={makeRow({
          actor: {
            profileId: 'p1',
            teamMemberId: 't1',
            fullName: 'Dishant Pujara',
            avatarUrl: 'https://example.org/avatar.webp',
            role: 'owner',
          },
        })}
        onOpen={() => {}}
      />,
    );
    const img = document.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://example.org/avatar.webp');
    expect(screen.getByText('Dishant Pujara')).toBeInTheDocument();
    expect(screen.getByText('Submitted a grant application')).toBeInTheDocument();
    expect(screen.getByText(/Jul 1, 2026/)).toBeInTheDocument();
  });

  it('renders initials fallback for a departed member with no avatar', () => {
    render(
      <AuditRow
        row={makeRow({
          actor: {
            profileId: 'p2',
            teamMemberId: null,
            fullName: null,
            avatarUrl: null,
            role: null,
          },
        })}
        onOpen={() => {}}
      />,
    );
    const img = document.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toContain('dicebear');
  });

  it('renders the Phil gold Brain identity for agent rows', () => {
    render(
      <AuditRow
        row={makeRow({ actionName: 'phil.v3.turn', isAgent: true, actor: null })}
        onOpen={() => {}}
      />,
    );
    expect(screen.getByTestId('audit-row-phil-identity')).toBeInTheDocument();
    expect(screen.getByText('Phil')).toBeInTheDocument();
  });

  it('shows the workspace chip with the resolved workspace accent', () => {
    render(<AuditRow row={makeRow({ actionName: 'grant_submit' })} onOpen={() => {}} />);
    const chip = screen.getByTestId('audit-row-workspace-chip');
    expect(chip.getAttribute('title')).toBe('Grant Management');
    // grants accent #9B59B6 -> rgb(155, 89, 182)
    expect(chip.style.color).toContain('155, 89, 182');
  });

  it('shows a status pill for pending rows and opens on click', () => {
    const onOpen = vi.fn();
    const row = makeRow({ status: 'pending_approval' });
    render(<AuditRow row={row} onOpen={onOpen} />);
    expect(screen.getByText('Waiting for approval')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button'));
    expect(onOpen).toHaveBeenCalledWith(row);
  });
});
