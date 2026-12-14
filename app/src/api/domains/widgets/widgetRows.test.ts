import { describe, expect, it } from 'vitest';
import { installRow } from './widgetTestClient';
import { toRunSummary, toWidgetInstall } from './widgetRows';

const row = (status: string) => ({
  id: 'run-1',
  install_id: 'install-1',
  status,
  level: 'approve',
  result_summary: 'Matched 3 gifts.',
  result_citations: [],
  counted: false,
  finished_at: '2026-10-20T15:00:00.000Z',
  created_at: '2026-10-20T14:59:00.000Z',
});

describe('toWidgetInstall page assignment', () => {
  it('preserves the implicit Overview and a saved page', () => {
    expect(toWidgetInstall(installRow())?.pageId).toBeNull();
    expect(toWidgetInstall(installRow({ page_id: 'page-1' }))?.pageId).toBe('page-1');
  });

  it('refuses an install returned without its page column', () => {
    const { page_id: _missing, ...oldRow } = installRow();
    expect(toWidgetInstall(oldRow)).toBeNull();
  });
});

describe('toRunSummary', () => {
  it('keeps a run that waits on a person instead of dropping it', () => {
    expect(toRunSummary(row('awaiting_approval'))?.status).toBe('awaiting_approval');
  });

  it('still drops a status the table does not allow', () => {
    expect(toRunSummary(row('paused'))).toBeNull();
  });
});
