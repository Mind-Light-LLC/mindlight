import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import type { AuditEvent } from '@api';

/**
 * AuditPanel renders the append-only audit feed newest-first for one application,
 * with an honest empty state, a loading state, an error state, per-row provenance
 * from `detail`, and a "System" actor label for null-actor rows. The hook is mocked
 * so the panel is tested in isolation.
 */

const hookState: {
  events: AuditEvent[];
  loading: boolean;
  error: string | null;
} = { events: [], loading: false, error: null };

vi.mock('../../hooks/useGrantAuditEvents', () => ({
  useGrantAuditEvents: () => ({ ...hookState, refetch: () => undefined }),
}));

import AuditPanel from './AuditPanel';

function event(overrides: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: 'e1',
    applicationId: 'app1',
    eventType: 'ingestion',
    summary: 'Parsed NOFO and recorded 3 requirement(s).',
    actorId: null,
    detail: { method: 'nofo_parse', requirement_count: 3 },
    orderIndex: 0,
    createdAt: '2026-07-04T00:00:00.000Z',
    ...overrides,
  };
}

beforeEach(() => {
  hookState.events = [];
  hookState.loading = false;
  hookState.error = null;
});

describe('AuditPanel', () => {
  it('carries the audit-panel test id', () => {
    render(<AuditPanel applicationId="app1" />);
    expect(screen.getByTestId('audit-panel')).toBeInTheDocument();
  });

  it('renders the honest empty state when there are no events', () => {
    render(<AuditPanel applicationId="app1" />);
    expect(
      screen.getByText(/No audit events have been recorded for this application yet\./i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('audit-feed')).not.toBeInTheDocument();
  });

  it('renders a loading state', () => {
    hookState.loading = true;
    render(<AuditPanel applicationId="app1" />);
    expect(screen.getByText(/Loading the audit trail/i)).toBeInTheDocument();
  });

  it('renders an error state', () => {
    hookState.error = 'denied';
    render(<AuditPanel applicationId="app1" />);
    expect(screen.getByRole('alert')).toHaveTextContent(/denied/);
  });

  it('renders the feed and shows the provenance line when detail is present', () => {
    hookState.events = [event()];
    render(<AuditPanel applicationId="app1" />);
    expect(screen.getByTestId('audit-feed')).toBeInTheDocument();
    expect(screen.getByText(/Parsed NOFO and recorded 3 requirement\(s\)\./)).toBeInTheDocument();
    expect(screen.getByTestId('audit-event-provenance')).toHaveTextContent(/method: nofo_parse/);
  });

  it('omits the provenance line when detail is null', () => {
    hookState.events = [event({ detail: null })];
    render(<AuditPanel applicationId="app1" />);
    expect(screen.queryByTestId('audit-event-provenance')).not.toBeInTheDocument();
  });

  it('renders the System label for a null-actor row', () => {
    hookState.events = [event({ actorId: null })];
    render(<AuditPanel applicationId="app1" />);
    expect(screen.getByText('System')).toBeInTheDocument();
  });

  it('renders rows in the order provided (newest-first from the source)', () => {
    hookState.events = [
      event({ id: 'newest', summary: 'Newest event line.' }),
      event({ id: 'oldest', summary: 'Oldest event line.' }),
    ];
    render(<AuditPanel applicationId="app1" />);
    const rows = screen.getAllByTestId('audit-event-row');
    expect(rows[0]).toHaveTextContent('Newest event line.');
    expect(rows[1]).toHaveTextContent('Oldest event line.');
  });
});
