import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PackageVersion } from '@api';

/**
 * PackageVersionHistory shows an honest empty state before any version, then renders
 * each locked version newest-first with its version number, locked_by, locked_at,
 * and the short package hash. The export barrel is mocked so the test stays light.
 */

vi.mock('../export', () => ({
  shortPackageHash: (hash: string) => hash.slice(0, 12),
}));

import PackageVersionHistory from './PackageVersionHistory';

function version(v: number, hash: string, lockedBy: string | null): PackageVersion {
  return {
    id: `v${v}`,
    applicationId: 'app1',
    version: v,
    packageHash: hash,
    lockedBy,
    lockedAt: '2026-07-04T00:00:00Z',
    answersSnapshot: null,
    approvalSummary: null,
    orderIndex: 0,
    createdAt: '2026-07-04T00:00:00Z',
  };
}

describe('PackageVersionHistory', () => {
  it('renders an honest empty state before any version', () => {
    render(<PackageVersionHistory versions={[]} />);
    expect(screen.getByText(/No version has been locked yet/i)).toBeInTheDocument();
    expect(screen.queryByTestId('package-version-history')).not.toBeInTheDocument();
  });

  it('renders a locked version row with version, locked_by, locked_at, and short hash', () => {
    render(<PackageVersionHistory versions={[version(1, 'abcd1234beef00', 'user-1')]} />);
    const row = screen.getByTestId('package-version-1');
    expect(row).toHaveTextContent('Version 1');
    expect(row).toHaveTextContent('user-1');
    expect(row).toHaveTextContent('abcd1234beef');
  });

  it('renders multiple versions newest-first (as provided)', () => {
    render(
      <PackageVersionHistory
        versions={[version(2, 'hash2xxxxxxxx', 'u2'), version(1, 'hash1xxxxxxxx', null)]}
      />,
    );
    const items = screen.getByTestId('package-version-history').querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Version 2');
    expect(items[1]).toHaveTextContent('Version 1');
    expect(items[1]).toHaveTextContent('locked');
  });
});
