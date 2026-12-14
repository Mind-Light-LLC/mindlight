import { describe, expect, it } from 'vitest';
import { readOf } from '../grid/data/compliancePageData';
import { extractGrantReportItems } from './grantReportItems';

describe('grantReportItems', () => {
  it('deduplicates identical milestones across Wave 2 and application milestone tables and skips cancelled rows', () => {
    const items = extractGrantReportItems(
      {
        read: readOf(false, null),
        applications: [
          {
            id: 'app-1',
            status: 'awarded',
            grant_opportunity: [{ funder_name: 'Packard Foundation', title: 'Youth Climate' }],
          },
        ],
        grantMilestones: [
          {
            id: 'ms-w2',
            application_id: 'app-1',
            kind: 'report',
            title: 'Interim Report',
            due_date: '2026-11-01',
            status: 'open',
          },
          {
            id: 'ms-cancelled',
            application_id: 'app-1',
            kind: 'report',
            title: 'Cancelled Report',
            due_date: '2026-10-01',
            status: 'cancelled',
          },
        ],
        applicationMilestones: [
          {
            id: 'ms-app-dup',
            application_id: 'app-1',
            title: 'interim report',
            due_date: '2026-11-01',
            status: 'pending',
          },
        ],
        grantRecords: [
          {
            id: 'grant-direct',
            status: 'active',
            funder_name: 'Kresge Foundation',
            title: 'Health Equity',
            report_due_at: '2026-12-15',
          },
        ],
      },
      '2026-11-01',
    );

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: 'grant-ms:ms-w2',
      funderOrAuthority: 'Packard Foundation',
      daysRemaining: 0,
      statusLabel: 'Due today',
      citation: { marker: '[record:grant_milestones/ms-w2]' },
    });
    expect(items[1]).toMatchObject({
      id: 'grant-due:grant-direct',
      funderOrAuthority: 'Kresge Foundation',
      dueDate: '2026-12-15',
      citation: { marker: '[record:nonprofit_grants/grant-direct]' },
    });
  });
});
