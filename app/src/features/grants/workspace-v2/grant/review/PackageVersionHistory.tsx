import React from 'react';
import type { PackageVersion } from '@api';
import { GRANT_WORKSPACE_TOKENS as T } from '../../grantWorkspaceTokens';
import { shortPackageHash } from '../export';

/**
 * The locked-version history for the Review and Approval stage. Renders each locked
 * version newest-first (the list arrives newest-first from the source, so this does
 * not re-sort) with its version number, who locked it, when, and the short package
 * hash. Honest empty state before any version is locked. Presentational only.
 */

export interface PackageVersionHistoryProps {
  versions: PackageVersion[];
  /** Parent read failure. Distinct from "no version locked yet". */
  error?: string | null;
}

/** A readable date, or the raw string when it cannot be parsed. Never throws. */
function formatLockedAt(value: string): string {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value || 'unknown time';
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

const PackageVersionHistory: React.FC<PackageVersionHistoryProps> = ({
  versions,
  error = null,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <h4 style={{ color: T.ink, fontSize: '0.85rem', fontWeight: 600, margin: 0 }}>
        Locked versions
      </h4>
      {error ? (
        <p role="alert" style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
          {error}
        </p>
      ) : versions.length === 0 ? (
        <p style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
          No version has been locked yet. Once every required role has approved, a reviewer can lock
          an immutable snapshot here.
        </p>
      ) : (
        <ol
          data-testid="package-version-history"
          style={{
            margin: 0,
            paddingLeft: '1.1rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
          }}
        >
          {versions.map((version) => (
            <li
              key={version.id || `${version.applicationId}-${version.version}`}
              data-testid={`package-version-${version.version}`}
              style={{ color: T.ink, fontSize: '0.8rem' }}
            >
              <strong>Version {version.version}</strong>
              {version.lockedBy ? ` locked by ${version.lockedBy}` : ' locked'}
              {' on '}
              {formatLockedAt(version.lockedAt)}{' '}
              <span style={{ color: T.muted }}>(hash {shortPackageHash(version.packageHash)})</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};

export default PackageVersionHistory;
