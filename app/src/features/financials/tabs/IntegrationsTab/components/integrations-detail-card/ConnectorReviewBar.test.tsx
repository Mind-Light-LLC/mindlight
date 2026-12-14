import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ConnectorReviewBar } from './ConnectorReviewBar';

afterEach(cleanup);

const meta = {
  certification_status: 'draft',
  latest_reconciliation: { status: 'needs_review' },
  latest_warning_count: 2,
  latest_error_count: 1,
};

describe('recorded connector activity', () => {
  it('labels a valid stored date without claiming success or freshness', () => {
    const timestamp = '2020-01-02T03:04:05Z';
    render(<ConnectorReviewBar connectorMeta={meta} lastSyncedAt={timestamp} />);
    expect(screen.getByText('Recorded sync activity')).toBeVisible();
    expect(screen.getByText(new Date(timestamp).toLocaleString())).toBeVisible();
    expect(screen.queryByText(/Last Sync|Last successful sync|LIVE/)).not.toBeInTheDocument();
    expect(screen.getByText('Needs Review')).toBeVisible();
    expect(screen.getByText('2')).toBeVisible();
    expect(screen.getByText('1')).toBeVisible();
  });

  it.each([undefined, null, '', '   ', 'always', 'not-a-date', 12345, { time: '2026-01-01' }])(
    'does not invent activity for %j',
    (timestamp) => {
      render(<ConnectorReviewBar connectorMeta={meta} lastSyncedAt={timestamp} />);
      expect(screen.getByText('Recorded sync activity')).toBeVisible();
      expect(screen.getByText('Not recorded')).toBeVisible();
      expect(screen.queryByText(/Invalid Date|Not yet synced|Last Sync/)).not.toBeInTheDocument();
    },
  );

  it('preserves review fallback metadata with a valid activity date', () => {
    render(
      <ConnectorReviewBar
        connectorMeta={{
          review: { reconciliation: { status: 'balanced' }, warningCount: 3, errorCount: 4 },
        }}
        lastSyncedAt="2026-09-12T10:00:00Z"
      />,
    );
    expect(screen.getByText('Balanced')).toBeVisible();
    expect(screen.getByText('3')).toBeVisible();
    expect(screen.getByText('4')).toBeVisible();
  });

  it('keeps an absent connector record empty', () => {
    const { container } = render(
      <ConnectorReviewBar connectorMeta={null} lastSyncedAt="2026-09-12T10:00:00Z" />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
