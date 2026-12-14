import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StatusSnapshot } from '@api/domains/statusPublic';

const snapshotMock = vi.fn();

vi.mock('@api/domains/statusPublic', () => ({
  statusPublicApi: { snapshot: () => snapshotMock() },
}));

// Imported after the mock so the hook binds to it.
const { default: StatusPage } = await import('./StatusPage');

function isoDaysAgo(offset: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - offset);
  return date.toISOString().slice(0, 10);
}

function buildSnapshot(overrides: Partial<StatusSnapshot> = {}): StatusSnapshot {
  return {
    checkedAt: new Date().toISOString(),
    uptimeWindowDays: 90,
    components: [
      { slug: 'api', name: 'API', description: 'Edge functions.', sort_order: 10 },
      { slug: 'database', name: 'Database', description: 'Postgres.', sort_order: 20 },
    ],
    checks: [
      { slug: 'api', status: 'operational', latencyMs: 42, note: 'Responding normally.' },
      { slug: 'database', status: 'outage', latencyMs: 120, note: 'Query failed.' },
    ],
    uptime: [
      { component_slug: 'api', day: isoDaysAgo(0), uptime_pct: 100, sample_count: 288 },
      { component_slug: 'database', day: isoDaysAgo(0), uptime_pct: 82.5, sample_count: 288 },
    ],
    incidents: [],
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  snapshotMock.mockReset();
});

describe('StatusPage', () => {
  it('renders the loading state before data arrives', () => {
    snapshotMock.mockReturnValue(new Promise(() => {}));
    render(<StatusPage />);
    expect(screen.getByText(/Checking every component now/i)).toBeTruthy();
  });

  it('reports the worst component in the banner, not a rosy average', async () => {
    snapshotMock.mockResolvedValue(buildSnapshot());
    render(<StatusPage />);

    await waitFor(() => expect(screen.getByText('Service disruption')).toBeTruthy());
    // One healthy component must not turn a database outage into "operational".
    expect(screen.queryByText('All systems operational')).toBeNull();
    expect(screen.getByText('Query failed.')).toBeTruthy();
  });

  it('shows an actionable error state without leaking exception text', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    snapshotMock.mockRejectedValue(new Error("Cannot read properties of null (reading 'x')"));
    render(<StatusPage />);

    await waitFor(() =>
      expect(screen.getByText(/Could not reach the status service/i)).toBeTruthy(),
    );
    expect(screen.getByText(/The status service did not respond/i)).toBeTruthy();
    expect(screen.queryByText(/Cannot read properties of null/i)).toBeNull();
    expect(screen.getByRole('button', { name: /Try again/i })).toBeTruthy();
  });

  it('states plainly that the targets are not a contractual SLA', async () => {
    snapshotMock.mockResolvedValue(buildSnapshot());
    render(<StatusPage />);
    await waitFor(() => expect(screen.getByText(/not a contractual/i)).toBeTruthy());
  });
});
