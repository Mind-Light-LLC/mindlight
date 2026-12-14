import type { ReportNode, SavedReportRevision } from '@features/artifacts';

export const textNode = (text: string): ReportNode => ({ type: 'text', text });
export const paragraph = (text: string): ReportNode => ({
  type: 'paragraph',
  content: text ? [textNode(text)] : [],
});
export const tableNode = (rows: number): ReportNode => ({
  type: 'table',
  content: [
    {
      type: 'tableRow',
      content: ['Category', 'Amount'].map((text) => ({
        type: 'tableHeader',
        content: [paragraph(text)],
      })),
    },
    ...Array.from({ length: rows }, (_, i) => ({
      type: 'tableRow',
      content: [`Program expense ${i + 1}`, i === 0 ? '' : `$${i}.25`].map((text) => ({
        type: 'tableCell',
        content: [paragraph(text)],
      })),
    })),
  ],
});
export function exportFixture(): SavedReportRevision {
  return {
    artifactId: 'report-1',
    nonprofitId: 'org-1',
    checkpointId: 'checkpoint-1',
    version: 1,
    actorId: 'staff-1',
    savedAt: '2026-09-09T12:00:00Z',
    doc: {
      type: 'doc',
      content: [
        paragraph('Año de acción: café, Ω, Ж.'),
        { type: 'reportMetric', attrs: { metricId: 'spent' } },
        tableNode(2),
      ],
      attrs: {
        reporting: {
          schemaVersion: 1,
          reportId: 'report-1',
          title: 'Quarterly grant report',
          scope: {
            nonprofitId: 'org-1',
            grantId: 'grant-1',
            programIds: ['program-1'],
            reportFamily: 'grant-progress',
            periodStart: '2026-04-01',
            periodEnd: '2026-06-30',
            bounds: 'inclusive',
            recipient: 'Example funder',
            dueOn: '2026-07-31',
            preparer: 'Example preparer',
            reviewer: 'Example reviewer',
          },
          template: {
            id: 'grant-progress',
            version: '1',
            issuer: 'Example funder',
            jurisdiction: 'US',
            framework: 'Recipient-defined progress report',
            effectiveDate: '2026-01-01',
            sourceUrl: 'https://www.grants.gov/learn-grants/grant-reporting',
            requiredFields: ['recipient', 'preparer', 'reviewer'],
            customization: 'Narrative and presentation; facts remain bound to records.',
          },
          brand: {
            theme: {
              orgName: 'Example nonprofit',
              logoUrl: null,
              accent: '#466044',
              accentInk: '#334433',
              fontHeading: 'Liberation Sans',
              fontBody: 'Liberation Sans',
              ground: '#ffffff',
              ink: '#14110b',
            },
            logo: { state: 'missing', sourceUrl: null, dataUrl: null, sha256: null },
            fontStatus: 'fallback',
          },
          metrics: [
            {
              id: 'spent',
              label: 'Spending in period',
              nonprofitId: 'org-1',
              grantId: 'grant-1',
              periodStart: '2026-04-01',
              periodEnd: '2026-06-30',
              value: 0,
              state: 'complete',
              unit: 'money',
              currency: 'USD',
              role: 'actual',
              population: null,
              denominator: null,
              sourceIds: ['source-1'],
              provenance: {
                id: 'grant.spent',
                label: 'Spending in period',
                formula: 'Sum of attributed expenses in the reporting period.',
                sources: [{ label: 'Recorded expenses', kind: 'workspace' }],
                gaps: [],
              },
            },
          ],
          sources: [
            {
              id: 'source-1',
              nonprofitId: 'org-1',
              recordId: 'transaction-1',
              dateField: 'transaction_date',
              state: 'complete',
              observedAt: '2026-09-09T11:00:00Z',
              value: { amount: 0, transaction_date: '2026-06-30' },
              evidenceRef: 'receipt-1',
            },
          ],
          review: {
            status: 'draft',
            reviewerId: null,
            reviewedAt: null,
            reviewedRevision: null,
            reviewedArtifactId: null,
            reviewedCheckpointId: null,
          },
        },
      },
    },
  };
}
