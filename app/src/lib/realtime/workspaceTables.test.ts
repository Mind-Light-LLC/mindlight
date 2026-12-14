import { describe, expect, it } from 'vitest';
import { WORKSPACE_TABLES, buildWorkspaceQueryKey } from './workspaceTables';

describe('WORKSPACE_TABLES', () => {
  it('tracks the unified grant applications table without legacy nonprofit_grants', () => {
    const tables = WORKSPACE_TABLES.map((entry) => entry.table);
    expect(tables).toContain('nonprofit_grant_applications');
    expect(tables).not.toContain('nonprofit_grants');
  });

  it('defines unique table names and non-empty query keys', () => {
    const tables = WORKSPACE_TABLES.map((entry) => entry.table);
    expect(new Set(tables).size).toBe(tables.length);
    for (const entry of WORKSPACE_TABLES) {
      expect(entry.table.trim().length).toBeGreaterThan(0);
      expect(entry.queryKey.length).toBeGreaterThan(0);
    }
  });
});

describe('buildWorkspaceQueryKey', () => {
  it('prefixes each table queryKey with workspace and nonprofitId', () => {
    const grantApps = WORKSPACE_TABLES.find(
      (entry) => entry.table === 'nonprofit_grant_applications',
    );
    expect(grantApps).toBeDefined();
    expect(buildWorkspaceQueryKey('np-1', grantApps!)).toEqual([
      'workspace',
      'np-1',
      'grantApplications',
    ]);
  });

  it('registers phil_notifications under the philInbox query key', () => {
    const philNotices = WORKSPACE_TABLES.find((entry) => entry.table === 'phil_notifications');
    expect(philNotices).toBeDefined();
    expect(buildWorkspaceQueryKey('np-1', philNotices!)).toEqual([
      'workspace',
      'np-1',
      'philInbox',
    ]);
  });
});
