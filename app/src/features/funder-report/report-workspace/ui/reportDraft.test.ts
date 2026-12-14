import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { GrantReportLoadResult } from '@api';
import { resolveDocumentTheme } from '@features/artifacts';
import { prepareGrantDraft } from './reportDraft';
import { reportFixture } from './workspaceFixture.testData';
import { initialSetup, type NewReportProps, type SetupFields } from './types';

const mocks = vi.hoisted(() => ({ load: vi.fn(), build: vi.fn(), capture: vi.fn() }));
vi.mock('@api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api')>()),
  loadGrantReportSources: mocks.load,
}));
vi.mock('@features/funder-report', () => ({
  loadGrantReportSnapshotBuilder: vi.fn(async () => mocks.build),
}));
vi.mock('@lib/export/reportAssets', () => ({ captureReportBrand: mocks.capture }));

const loaded = { status: 'complete', data: {} } as unknown as GrantReportLoadResult;
const props: NewReportProps = {
  nonprofitId: 'org-1',
  organizationName: 'Example nonprofit',
  actorId: 'staff-1',
  theme: resolveDocumentTheme({ orgName: 'Example nonprofit' }),
  brandError: false,
  awardedGrantIds: ['grant-1'],
  onSaved: vi.fn(),
};
const fields: SetupFields = {
  ...initialSetup,
  grantId: 'grant-1',
  awardConfirmed: true,
  periodStart: '2026-01-01',
  periodEnd: '2026-03-31',
  recipient: 'Example funder',
  preparer: 'Staff',
  reviewer: 'Reviewer',
  currency: 'USD',
  currencyConfirmed: true,
  omitLogo: true,
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.load.mockResolvedValue(loaded);
  mocks.capture.mockResolvedValue({ brand: reportFixture().doc.attrs.reporting.brand, issues: [] });
  mocks.build.mockReturnValue({
    doc: reportFixture().doc,
    issues: ['Currency declaration retained.'],
  });
});

describe('award report preparation', () => {
  it('rejects a grant outside the explicit awarded selection before reading financial data', async () => {
    await expect(
      prepareGrantDraft(
        { ...props, awardedGrantIds: [] },
        fields,
        reportFixture().artifactId,
        null,
      ),
    ).rejects.toThrow(/awarded grant/i);
    expect(mocks.load).not.toHaveBeenCalled();
  });

  it('keeps visible model qualifications with a usable captured draft', async () => {
    const result = await prepareGrantDraft(
      props,
      { ...fields, recipientRequirementsConfirmed: true },
      reportFixture().artifactId,
      null,
    );
    expect(result.doc.attrs.reporting.title).toBe('Quarterly grant report');
    expect(result.issues).toEqual(['Currency declaration retained.']);
    expect(mocks.build.mock.calls[0][0].setup).toMatchObject({
      nonprofitId: 'org-1',
      grantId: 'grant-1',
      recipientRequirementsConfirmed: true,
      currency: 'USD',
    });
  });

  it('keeps an unavailable source distinct from an empty report', async () => {
    mocks.load.mockResolvedValue({
      ...loaded,
      data: null,
      error: { message: 'Access is unavailable.' },
    });
    await expect(
      prepareGrantDraft(props, fields, reportFixture().artifactId, null),
    ).rejects.toThrow('Access is unavailable.');
    expect(mocks.build).not.toHaveBeenCalled();
  });

  it('does not create a draft when the snapshot builder rejects the confirmed scope', async () => {
    mocks.build.mockReturnValue({ doc: null, issues: ['Source coding is incomplete.'] });
    await expect(
      prepareGrantDraft(props, fields, reportFixture().artifactId, null),
    ).rejects.toThrow('Source coding is incomplete.');
  });
});
