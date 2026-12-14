import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { AuditEvent } from '@api';
import OrgAuditRow from './OrgAuditRow';

/**
 * OrgAuditRow renders one org-audit feed row: event-type badge, application label,
 * actor label (System when actorId is null), timestamp, clamped summary, and a
 * compact provenance line (omitted when detail is null). No `@api` call here; the
 * row is a pure presenter fed a resolved application label.
 */

function event(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: 'e1',
    applicationId: 'app1',
    eventType: 'approval',
    summary: 'Signed off by the reviewer.',
    actorId: 'abcdef1234567890',
    detail: { method: 'manual', reviewer_count: 2 },
    orderIndex: 0,
    createdAt: '2026-07-01T12:00:00.000Z',
    ...overrides,
  };
}

function renderRow(overrides: Partial<AuditEvent> = {}, label = 'Ford Foundation') {
  return render(<OrgAuditRow event={event(overrides)} applicationLabel={label} />);
}

describe('OrgAuditRow', () => {
  it('renders the event type, application label, actor, summary, and provenance', () => {
    renderRow();
    expect(screen.getByText('Approval')).toBeInTheDocument();
    expect(screen.getByTestId('org-audit-row-application')).toHaveTextContent('Ford Foundation');
    expect(screen.getByText(/Actor abcdef12/)).toBeInTheDocument();
    expect(screen.getByText('Signed off by the reviewer.')).toBeInTheDocument();
    expect(screen.getByTestId('org-audit-row-provenance')).toHaveTextContent('method: manual');
    expect(screen.getByTestId('org-audit-row-provenance')).toHaveTextContent('reviewer_count: 2');
  });

  it('renders the timestamp with a datetime attribute', () => {
    const { container } = renderRow();
    const time = container.querySelector('time');
    expect(time).not.toBeNull();
    expect(time).toHaveAttribute('datetime', '2026-07-01T12:00:00.000Z');
  });

  it('renders the System label when the actor is null', () => {
    renderRow({ actorId: null });
    expect(screen.getByText('System')).toBeInTheDocument();
  });

  it('omits the provenance line when detail is null', () => {
    renderRow({ detail: null });
    expect(screen.queryByTestId('org-audit-row-provenance')).toBeNull();
  });
});
