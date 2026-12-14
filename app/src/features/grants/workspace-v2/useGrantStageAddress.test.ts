import { describe, expect, it } from 'vitest';

import { GRANT_STAGES } from './grant/grantStageModel';
import { buildGrantStageTabId, parseStageFromTab } from './useGrantStageAddress';

/**
 * The pure half of the stage address (D1.5c). The hook itself is exercised
 * through `GrantWorkspaceV2.test.tsx`, under a router, where the URL is real.
 */
describe('grant stage address', () => {
  it('builds grants:<applicationId>:<stage>', () => {
    expect(buildGrantStageTabId('app-1', 'audit')).toBe('grants:app-1:audit');
  });

  it('round-trips every stage', () => {
    for (const { key } of GRANT_STAGES) {
      expect(parseStageFromTab(buildGrantStageTabId('app-1', key))).toBe(key);
    }
  });

  it('reads no stage from a bare application or lens address', () => {
    expect(parseStageFromTab('grants:app-1')).toBeNull();
    expect(parseStageFromTab('grants:library')).toBeNull();
    expect(parseStageFromTab('grants')).toBeNull();
  });

  it('rejects a third segment that is not a stage, and another workspace', () => {
    expect(parseStageFromTab('grants:app-1:bogus')).toBeNull();
    expect(parseStageFromTab('financials:spending:inbox')).toBeNull();
    expect(parseStageFromTab(null)).toBeNull();
    expect(parseStageFromTab(undefined)).toBeNull();
  });
});
