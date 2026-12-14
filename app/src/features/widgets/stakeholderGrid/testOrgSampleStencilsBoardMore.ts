import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import { okChip, sChk, sFeed, sRost } from './testOrgSampleStencilBuilders';

const chk = (id: string, title: string, chip: string, detail?: string) => ({
  id,
  title,
  detail,
  state: 'done' as const,
  status: okChip(chip),
});
const fd = (id: string, title: string, detail: string, at: string, when: string) => ({
  id,
  title,
  detail,
  at,
  when,
});

export const BOARD_MORE_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> = {
  'board-signed-minutes-vault': sFeed(
    [
      fd(
        'min-1',
        'Q3 2026 Board Minutes & Bylaws Packet',
        'SHA-256 sealed',
        '2026-10-15T18:00:00Z',
        'Oct 15',
      ),
      fd(
        'min-2',
        'FY2026 Budget Adoption Minutes',
        'Secretary attested',
        '2026-07-18T18:00:00Z',
        'Jul 18',
      ),
    ],
    'FY24-26',
    'No signed board minutes archived yet.',
  ),
  'inspect-audit-log': sFeed(
    [
      fd(
        'log-1',
        'Tranche release hash verified',
        'INSERT + SELECT only',
        '2026-12-06T16:20:00Z',
        'Dec 6',
      ),
      fd(
        'log-2',
        'Grant covenant check sealed',
        'Zero mutation privileges',
        '2026-12-04T14:10:00Z',
        'Dec 4',
      ),
    ],
    'Q4',
    'No immutable audit entries recorded yet.',
  ),
  'board-conflict-disclosures': sChk(
    7,
    7,
    [
      chk('coi-1', 'Form 990 Part VI Line 12 COI forms', 'Signed', '7 of 7 officers & directors'),
      chk('coi-2', 'Whistleblower & retention policies', 'Current', 'Annual board attestation'),
    ],
    'Annual conflict disclosures pending.',
  ),
  'board-signatory-matrix': sRost(
    2,
    'signers',
    [
      {
        id: 'sig-1',
        title: 'Executive Director',
        detail: 'Primary check/ACH signer',
        kind: 'person',
        status: okChip('Active'),
      },
      {
        id: 'sig-2',
        title: 'Board Treasurer',
        detail: 'Dual-control >$10K wires',
        kind: 'person',
        status: okChip('Dual >$10K'),
      },
    ],
    [{ label: 'Active signers', tone: 'ok', count: 2 }],
    'No authorized bank signatories configured.',
  ),
};
