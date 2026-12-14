import { describe, expect, it } from 'vitest';
import type { StructuredGrant } from '@api';
import type { MemoryEntry } from '../../../types';
import {
  PROOF_DOCS_COPY,
  filesFace,
  filesFigureModel,
  fundingFace,
  fundingFigureModel,
  storiesFace,
  storiesFigureModel,
  type AspirationRecord,
  type ProofDocumentItem,
} from './evidenceFaces';

const NOW = new Date('2026-11-16T12:00:00Z');

const grant = (over: Partial<StructuredGrant> = {}): StructuredGrant => ({
  id: 'g-1',
  nonprofitId: 'np-1',
  title: 'Harbor Youth Fellowship',
  grantName: 'Harbor Youth Fellowship',
  funderName: 'California Arts Council',
  status: 'awarded',
  amountRequested: 75_000,
  deadline: null,
  focusArea: null,
  ...over,
});

const doc = (over: Partial<ProofDocumentItem> = {}): ProofDocumentItem => ({
  title: 'IRS Determination Letter.pdf',
  discipline: 'finances',
  createdAt: '2026-11-10T00:00:00Z',
  ...over,
});

describe('evidenceFaces', () => {
  it('guards 501(c)(3) copy with zero-width non-joiners so Manrope never draws a copyright glyph', () => {
    expect(PROOF_DOCS_COPY).toContain('501(\u200cc\u200c)(3)');
    expect(PROOF_DOCS_COPY).not.toContain('501(c)(3)');
  });

  it('builds Funders and grants headline, active count, nearest 60-day deadline chip, and popup rows', () => {
    expect(fundingFace([], NOW)).toBeNull();

    const populated = fundingFace(
      [
        grant({
          id: 'g-1',
          title: 'Harbor Youth Fellowship',
          status: 'awarded',
          amountRequested: 75_000,
          deadline: '2026-12-15T00:00:00Z',
        }),
        grant({
          id: 'g-2',
          title: null,
          grantName: null,
          funderName: 'Weingart Foundation',
          status: 'submitted',
          amountRequested: 50_000,
          deadline: '2026-11-28T00:00:00Z',
        }),
        grant({
          id: 'g-3',
          title: 'Declined Cycle',
          status: 'declined',
          amountRequested: 40_000,
          deadline: '2026-11-20T00:00:00Z',
        }),
      ],
      NOW,
    );

    expect(populated).toEqual({
      headline: '$125,000',
      subtitle: '2 active grants',
      when: 'From Grants',
      chip: 'Due Nov 28, 2026',
      rows: [
        ['Harbor Youth Fellowship', 'awarded · $75,000 · Due Dec 15, 2026'],
        ['Weingart Foundation', 'submitted · $50,000 · Due Nov 28, 2026'],
        ['Declined Cycle', 'declined · $40,000 · Due Nov 20, 2026'],
      ],
    });
  });

  it('falls back to grant count when no dollar amounts exist and omits distant or past deadlines', () => {
    const face = fundingFace(
      [
        grant({
          title: 'Unpriced LOI',
          status: 'draft',
          amountRequested: null,
          deadline: '2027-04-01T00:00:00Z',
        }),
        grant({
          id: 'g-past',
          title: 'Past Deadline Grant',
          status: null,
          amountRequested: null,
          deadline: null,
        }),
      ],
      NOW,
    );
    expect(face?.headline).toBe('2 grants');
    expect(face?.subtitle).toBe('2 active grants');
    expect(face?.chip).toBeNull();
    expect(face?.rows).toEqual([
      ['Unpriced LOI', 'draft · Due Apr 1, 2027'],
      ['Past Deadline Grant', 'On record'],
    ]);
  });

  it('builds Proof documents summary, latest added date, fallback copy, and 12-row popup cap', () => {
    expect(filesFace([])).toBeNull();

    const single = filesFace([
      doc({ title: '  ', name: 'Form 990 FY25.pdf', updatedAt: '2026-11-12T00:00:00Z' }),
      doc({ title: 'Bylaws Signed.pdf', discipline: null, createdAt: '2026-10-02T00:00:00Z' }),
    ]);
    expect(single).toEqual({
      headline: '2 files',
      subtitle: 'Form 990 FY25.pdf, Bylaws Signed.pdf',
      when: 'From Files · last added Nov 12, 2026',
      rows: [
        ['Form 990 FY25.pdf', 'Finances · Nov 12, 2026'],
        ['Bylaws Signed.pdf', 'Oct 2, 2026'],
      ],
    });

    const untitledMany = Array.from({ length: 15 }, () => ({
      title: '   ',
      discipline: null,
      createdAt: null,
    }));
    const capped = filesFace(untitledMany);
    expect(capped?.headline).toBe('15 files');
    expect(capped?.subtitle).toBe(PROOF_DOCS_COPY);
    expect(capped?.when).toBe('From Files');
    expect(capped?.rows).toHaveLength(12);
    expect(capped?.rows[0]).toEqual(['Untitled file', 'Unfiled']);
  });

  it('filters retired/deleted outcomes and candidate/forgotten/non-impact memories in storiesFace', () => {
    const aspirations: AspirationRecord[] = [
      {
        title: 'Graduate 90% of fellows',
        description: 'Annual cohort completion',
        metric: 'Cohort completion rate',
        deleted_at: null,
        retired_at: null,
      },
      {
        title: 'Retired outcome',
        description: 'Old target',
        metric: null,
        deleted_at: null,
        retired_at: '2026-01-01T00:00:00Z',
      },
      {
        title: 'Deleted outcome',
        description: null,
        metric: null,
        deleted_at: '2026-02-01T00:00:00Z',
        retired_at: null,
      },
    ];
    const entries: MemoryEntry[] = [
      {
        id: 'm-1',
        status: 'approved',
        content: 'Testimonial: 42 alumni reached paid creative placements this fall.',
      },
      {
        id: 'm-2',
        status: 'candidate',
        content: 'Outcome candidate waiting for approval.',
      },
      {
        id: 'm-3',
        status: 'forgotten',
        content: 'Forgotten impact metric.',
      },
      {
        id: 'm-4',
        status: 'superseded',
        content: 'Superseded impact result.',
      },
      {
        id: 'm-5',
        status: 'active',
        content: 'Our EIN is 99-0202611 and headquarters are in San Pedro.',
      },
    ];

    expect(storiesFace([aspirations[1]!, aspirations[2]!], [entries[1]!, entries[4]!])).toBeNull();

    const face = storiesFace(aspirations, entries);
    expect(face).toEqual({
      headline: '2 results',
      subtitle: '1 outcome · 1 saved story',
      when: 'From Programs and Memory',
      rows: [
        ['Graduate 90% of fellows', 'Cohort completion rate'],
        ['Saved story', 'Testimonial: 42 alumni reached paid creative placements this fall.'],
      ],
    });
  });

  it('builds figure stencil models for funding, files, and stories with summary safety', () => {
    expect(fundingFigureModel([], NOW)).toEqual({
      value: { display: '0', unit: 'grants', zero: true },
      line: 'No grants on record yet.',
    });
    expect(
      fundingFigureModel(
        [
          grant({
            amountRequested: 60_000,
            deadline: '2026-11-28T00:00:00Z',
          }),
        ],
        NOW,
      ),
    ).toEqual({
      value: { display: '$60,000' },
      status: { label: 'Due Nov 28, 2026', tone: 'warn' },
      line: '1 active grant',
    });

    expect(filesFigureModel([], { visibility: 'full' })).toEqual({
      value: { display: '0', unit: 'files', zero: true },
      line: `Photos, spreadsheets, slides, and your ${PROOF_DOCS_COPY} are not uploaded yet.`,
    });
    const fileItems = [doc({ title: 'Bylaws.pdf' }), doc({ title: 'Audit.pdf' })];
    expect(filesFigureModel(fileItems, { visibility: 'full' })).toEqual({
      value: { display: '2', unit: 'files', zero: false },
      line: 'Bylaws.pdf, Audit.pdf',
    });
    expect(filesFigureModel(fileItems, { visibility: 'summary' })).toEqual({
      value: { display: '2', unit: 'files', zero: false },
      line: 'Files and uploads on record.',
    });

    expect(storiesFigureModel([], [])).toEqual({
      value: { display: '0', unit: 'results', zero: true },
      line: 'No outcomes or saved stories on record yet.',
    });
    expect(
      storiesFigureModel(
        [
          {
            title: 'Graduate 90% of fellows',
            description: null,
            metric: null,
            deleted_at: null,
            retired_at: null,
          },
        ],
        [],
      ),
    ).toEqual({
      value: { display: '1', unit: 'result', zero: false },
      line: '1 outcome · 0 saved stories',
    });
  });
});
