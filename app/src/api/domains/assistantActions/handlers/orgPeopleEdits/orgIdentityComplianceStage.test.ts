import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  update: vi.fn(),
  recordFact: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    update: (...args: unknown[]) => mocks.update(...args),
  },
}));

vi.mock('../../../orgAssertions', () => ({
  orgAssertionsApi: {
    recordFact: (...args: unknown[]) => mocks.recordFact(...args),
  },
}));

import { orgIdentityComplianceStage } from './orgIdentityComplianceStage';

describe('orgIdentityComplianceStage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let seq = 0;
    mocks.recordFact.mockImplementation(async (input: { fieldKey: string }) => {
      seq += 1;
      return { data: { id: `fact-${seq}`, field_key: input.fieldKey }, error: null };
    });
    mocks.update.mockResolvedValue({ data: { id: 'org-1' }, error: null });
  });

  it('records identity and governance assertions with provenance and updates safe nonprofits columns', async () => {
    const res = await orgIdentityComplianceStage(
      {
        ein: '943124567',
        legal_name: 'Asian Pacific Community Center',
        fiscal_year_end: '06-30',
        tax_exempt_subsection: '501(c)(3)',
        ruling_year: 1998,
        quorum_rule: 'Majority of directors then in office',
        board_size_min: 7,
        board_size_max: 15,
        workspace_file_id: 'ws-bylaws-1',
        evidence_quote: 'EIN 94-3124567; exempt under 501(c)(3); board of 7 to 15 directors.',
        source_location: 'IRS Letter p. 1; Bylaws Art. III Sec. 2',
      },
      'org-1',
    );

    expect(res.success).toBe(true);
    expect(mocks.recordFact).toHaveBeenCalledTimes(8);
    expect(mocks.recordFact).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        entityDomain: 'identity',
        fieldKey: 'ein',
        valueScalar: '94-3124567',
        sourceRecordId: 'ws-bylaws-1',
        supersessionReason: 'subsequent_filing',
      }),
    );
    expect(mocks.recordFact).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        entityDomain: 'governance',
        fieldKey: 'quorum_rule',
        valueScalar: 'Majority of directors then in office',
      }),
    );

    expect(mocks.update).toHaveBeenCalledWith('nonprofits', 'org-1', {
      ein: '94-3124567',
      name: 'Asian Pacific Community Center',
      irs_subsection: '501(c)(3)',
      fiscal_year_start_month: 7,
    });
    expect(res.data).toMatchObject({ nonprofitsUpdated: true });
  });

  it('succeeds honestly on org_assertions even when RLS denies updating nonprofits for non-admin approvers', async () => {
    mocks.update.mockResolvedValue({ data: null, error: { message: 'RLS denied' } });

    const res = await orgIdentityComplianceStage(
      {
        ein: '94-3124567',
        evidence_quote: 'Employer Identification Number: 94-3124567',
        source_location: 'IRS Letter p. 1',
      },
      'org-1',
    );

    expect(res.success).toBe(true);
    expect(res.data).toMatchObject({
      fieldsRecorded: ['ein'],
      nonprofitsUpdated: false,
    });
    expect(res.message).toContain('await an organization owner or admin');
  });

  it('rejects malformed EIN, inverted board size bounds, or missing provenance', async () => {
    const badEin = await orgIdentityComplianceStage(
      {
        ein: '12-345',
        evidence_quote: 'EIN 12-345',
        source_location: 'p. 1',
      },
      'org-1',
    );
    expect(badEin.success).toBe(false);

    const invertedBoard = await orgIdentityComplianceStage(
      {
        board_size_min: 15,
        board_size_max: 7,
        evidence_quote: 'Board size',
        source_location: 'Art. IV',
      },
      'org-1',
    );
    expect(invertedBoard.success).toBe(false);

    const missingFacts = await orgIdentityComplianceStage(
      {
        evidence_quote: 'Quote only',
        source_location: 'p. 1',
      },
      'org-1',
    );
    expect(missingFacts.success).toBe(false);
    expect(mocks.recordFact).not.toHaveBeenCalled();
  });
});
