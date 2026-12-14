import { describe, expect, it } from 'vitest';
import type { CorporateCsrLiveDataset } from './corporateCsrLiveProjectionHelpers';
import { deriveTeamShiftsCard } from './corporateCsrLiveProjectionsVtoShifts';

const emptyDs: CorporateCsrLiveDataset = {
  corporateName: 'Acme Corp',
  fiscalYear: 2026,
  policy: null,
  employees: [],
  matchRequests: [],
  payoutBatches: [],
  volunteerLogs: [],
  shiftHolds: [],
};

describe('corporateCsrLiveProjectionsVtoShifts', () => {
  it('returns "Not recorded" for unmeasured VTO, shift, batch, and department cards', () => {
    const keys = [
      'corp-payout-batches',
      'corp-department-matching',
      'corp-vto-allowance',
      'corp-upcoming-rosters',
      'shift-holds',
      'corp-waiver-readiness',
    ];
    for (const key of keys) {
      const card = deriveTeamShiftsCard(key, emptyDs, '2026-12-07T00:00:00Z');
      expect(card).not.toBeNull();
      expect(card?.isEmpty).toBe(true);
      expect(card?.headlineValue).toBe('Not recorded');
    }
    expect(deriveTeamShiftsCard('unknown-key', emptyDs, '2026-12-07T00:00:00Z')).toBeNull();
  });

  it('computes department matching breakdown from active employees', () => {
    const card = deriveTeamShiftsCard(
      'corp-department-matching',
      {
        ...emptyDs,
        employees: [
          {
            id: 'e1',
            corporate_principal_id: 'corp-1',
            tenant_id: 'corp-1',
            employee_email: 'a@acme.org',
            display_name: 'Alice',
            department: 'Engineering',
            annual_match_cap_cents: 500000,
            matched_ytd_cents: 300000,
            vto_allowance_hours: 16,
            vto_used_hours: 4,
            is_active: true,
            slack_user_id: null,
            created_at: '2026-01-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
            deleted_at: null,
          },
        ],
      },
      '2026-12-07T00:00:00Z',
    );
    expect(card?.isEmpty).toBe(false);
    expect(card?.headlineValue).toBe('1 dept');
    expect(card?.headlineUnit).toBe('Engineering leads');
  });
});
