import type { StakeholderStencilPayload } from './stakeholderStencilModels';
import { okChip, sAct, sCal, sChart, sChk, sFeed, sFig } from './testOrgSampleStencilBuilders';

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

export const FOUNDATION_MORE_SAMPLE_STENCILS: Readonly<Record<string, StakeholderStencilPayload>> =
  {
    'fnd-upcoming-visit-docket': sCal(
      [
        {
          id: 'uv-1',
          title: 'Pantry Cold-Chain Pre-Brief Review',
          date: '2026-12-11',
          when: 'Dec 11',
        },
        {
          id: 'uv-2',
          title: 'Harbor Civic Arts Pre-Brief Prep',
          date: '2026-12-14',
          when: 'Dec 14',
        },
      ],
      'No upcoming site visits scheduled.',
      'Open docket',
    ),
    'fnd-grantee-clarifications': sAct(
      4,
      'threads resolved',
      [
        {
          id: 'qa-1',
          title: 'Cold-chain utility voucher citation',
          detail: 'Answered in 8.2h median',
          status: okChip('Resolved'),
          iconName: 'MessageCircle',
        },
        {
          id: 'qa-2',
          title: 'Q4 pantry household count check',
          detail: 'Ledger voucher linked',
          status: okChip('Resolved'),
          iconName: 'MessageCircle',
        },
      ],
      'Zero open clarification threads.',
      'Open threads',
    ),
    'inspect-citations': sFeed(
      [
        fd(
          'cit-1',
          '1,420 households served voucher chain',
          'Zero-PII intake hash',
          '2026-12-06T16:00:00Z',
          'Dec 6',
        ),
        fd(
          'cit-2',
          'Q4 drawdown ledger reconciliation',
          '19 verified source links',
          '2026-12-03T11:30:00Z',
          'Dec 3',
        ),
      ],
      'Q4',
      'No citation-linked grantee outcomes recorded yet.',
    ),
    'fnd-zero-pii-attestation': sFig(
      '0 PII',
      'RLS enforced',
      '6 of 6 grantee rooms strictly aggregate-only',
      { status: okChip('Isolated') },
    ),
    'fnd-outcome-cost-efficiency': sFig(
      '$45.21',
      '/ household',
      'Reconciled across $64,200 verified spend (-7.8% vs Q2)',
      { status: okChip('Verified') },
    ),
    'fnd-board-docket-pack': sChk(
      3,
      3,
      [
        chk('dk-1', 'Pacific Horizon Renewal ($125K)', 'Cited'),
        chk('dk-2', 'Alameda Youth Literacy ($85K)', 'Cited'),
        chk('dk-3', 'AB 488 & 990 Appendix Pack', 'Ready'),
      ],
      'No trustee docket items staged.',
    ),
    'fnd-990pf-payout-schedule': sChart(
      'Part XIV',
      '18 grants',
      {
        variant: 'donut',
        rings: [
          { id: 'pc', label: 'PC 509(a)(1)/(2)', display: '18 charities', pct: 100 },
          { id: 'er', label: 'Expenditure Resp.', display: '0 ER grants', pct: 0 },
        ],
      },
      'Form 990-PF Part XIV recipient split',
      'No disbursed grants for Form 990-PF schedule.',
      { line: 'Human-Only CPA export gate active' },
    ),
  };
