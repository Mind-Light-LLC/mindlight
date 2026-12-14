import { resolveDocumentTheme, type SavedReportRevision } from '@features/artifacts';

export function reportFixture(): SavedReportRevision {
  return {
    artifactId: '00000000-0000-4000-8000-000000000001',
    nonprofitId: 'org-1',
    checkpointId: 'checkpoint-1',
    version: 1,
    savedAt: '2026-09-09T12:00:00Z',
    actorId: 'staff-1',
    doc: {
      type: 'doc',
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: '00000000-0000-4000-8000-000000000001',
          title: 'Quarterly grant report',
          scope: {
            nonprofitId: 'org-1',
            grantId: 'grant-1',
            programIds: [],
            reportFamily: 'grant-report',
            periodStart: '2026-01-01',
            periodEnd: '2026-03-31',
            bounds: 'inclusive',
            recipient: 'Example funder',
            dueOn: null,
            preparer: 'Example preparer',
            reviewer: 'Example reviewer',
          },
          template: {
            id: 'management-draft',
            version: '1',
            issuer: 'Mind Light',
            jurisdiction: 'Internal management use',
            framework: 'Internal management draft',
            effectiveDate: '2026-09-09',
            sourceUrl: 'https://mindlight.studio',
            requiredFields: [],
            customization: 'Recipient requirements unselected.',
          },
          brand: {
            theme: {
              ...resolveDocumentTheme({ orgName: 'Example nonprofit' }),
              fontBody: 'Liberation Sans',
              fontHeading: 'Liberation Sans',
            },
            logo: { state: 'missing', dataUrl: null, sourceUrl: null, sha256: null },
            fontStatus: 'fallback',
          },
          metrics: [],
          sources: [],
          review: {
            status: 'draft',
            reviewerId: null,
            reviewedRevision: null,
            reviewedAt: null,
            reviewedArtifactId: null,
            reviewedCheckpointId: null,
          },
        },
      },
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Recorded activities.' }] }],
    },
  };
}
