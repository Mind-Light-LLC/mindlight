import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { findStakeholderRoom } from '@api';
import { StakeholderRecordsTable } from './StakeholderRecordsTable';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';

describe('StakeholderRecordsTable', () => {
  it('renders honest empty posture when no records exist', () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const data = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    render(<StakeholderRecordsTable card={card} data={data} orgName="East Bay Foundation" />);

    expect(screen.getByTestId('inspector-records-pane')).toBeInTheDocument();
    expect(screen.getByTestId('records-empty-status')).toHaveTextContent(
      /^(Not recorded|Not connected)$/,
    );
  });

  it('supports search, status filtering, right-aligned tabular-nums, and row-level provenance click without SQL slugs', () => {
    const card = findStakeholderRoom('corporate', 'giving')!.cards[0];
    const data = deriveStakeholderCardData(card, {
      ...EMPTY_STAKEHOLDER_BUNDLE,
      csrPolicy: {
        id: 'csr-1',
        principal_id: 'corp-acme',
        tenant_id: 'corp-acme',
        annual_pool_cents: 50000000,
        deployed_cents: 12500000,
        match_ratio: 1,
        per_employee_cap_cents: 200000,
        team_grant_auto_limit_cents: 250000,
        cover_processing_fees: true,
        require_ca_ab488_verified: true,
        slack_team_id: 'T123',
        mcp_enabled: true,
        created_at: '2026-12-05T18:00:00.000Z',
        updated_at: '2026-12-05T20:00:00.000Z',
        deleted_at: null,
      },
    });
    const onInspect = vi.fn();

    render(
      <StakeholderRecordsTable
        card={card}
        data={data}
        orgName="Acme Cloud"
        onInspectRowProvenance={onInspect}
      />,
    );

    const amountCell = screen.getByText('$375,000');
    expect(amountCell).toHaveStyle({
      fontVariantNumeric: 'tabular-nums',
      textAlign: 'right',
    });

    fireEvent.click(screen.getByTestId(`record-provenance-${card.key}-slice-0`));
    expect(onInspect).toHaveBeenCalledTimes(1);
    const detail = screen.getByTestId('record-provenance-detail');
    expect(detail).toHaveTextContent('Verified ledger for Acme Cloud.');
    expect(detail.textContent).not.toMatch(/corporate_csr_policies|@api\//);

    fireEvent.change(screen.getByTestId('records-search-input'), {
      target: { value: 'Deployed' },
    });
    expect(screen.getByText('Deployed')).toBeInTheDocument();
    expect(screen.queryByText('Available')).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId('records-search-input'), {
      target: { value: 'zzzz-no-match' },
    });
    expect(screen.getByTestId('records-no-matches')).toBeInTheDocument();
  });

  it('pre-selects matching item/category and filters by period when initialFilter is supplied', () => {
    const card = findStakeholderRoom('corporate', 'volunteering')!.cards[3];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const data = {
      ...base,
      isEmpty: false,
      stencilPayload: {
        kind: 'calendar' as const,
        week: [
          { date: '2026-12-12', weekday: 'Sat', day: 12, count: 1, today: true },
          { date: '2026-12-13', weekday: 'Sun', day: 13, count: 1 },
        ],
        entries: [
          { id: 'shift-1', title: 'Saturday Pantry', date: '2026-12-12', when: 'Sat 9 AM' },
          { id: 'shift-2', title: 'Sunday Tutoring', date: '2026-12-13', when: 'Sun 1 PM' },
        ],
        zeroLine: 'No shifts',
      },
    };

    render(
      <StakeholderRecordsTable
        card={card}
        data={data}
        orgName="Acme Cloud"
        initialFilter={{ item: 'shift-2', period: '2026-12-13' }}
      />,
    );

    expect(screen.getByTestId('records-period-chip')).toHaveTextContent('Period: 2026-12-13');
    expect(screen.getByTestId('record-provenance-shift-2')).toBeInTheDocument();
    expect(screen.queryByText('Saturday Pantry')).not.toBeInTheDocument();
    expect(screen.getByTestId('record-provenance-detail')).toHaveTextContent('Sunday Tutoring');

    fireEvent.click(screen.getByTestId('records-period-chip'));
    expect(screen.getByText('Saturday Pantry')).toBeInTheDocument();
  });

  it('normalizes ISO-timestamp period filters on calendar payloads and keeps item selection visible if period misses', () => {
    const card = findStakeholderRoom('corporate', 'volunteering')!.cards[3];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const data = {
      ...base,
      isEmpty: false,
      stencilPayload: {
        kind: 'calendar' as const,
        week: [{ date: '2026-12-09', weekday: 'Wed', day: 9, count: 1, today: true }],
        entries: [
          {
            id: 'ev-1',
            title: 'Morning Briefing',
            date: '2026-12-08T09:00:00Z',
            when: 'Tue 9 AM',
          },
          {
            id: 'ev-2',
            title: 'Site visit ISO',
            date: '2026-12-09T14:00:00Z',
            when: 'Wed 2 PM',
          },
        ],
        zeroLine: 'Clear',
      },
    };

    const { rerender } = render(
      <StakeholderRecordsTable
        card={card}
        data={data}
        orgName="Acme Cloud"
        initialFilter={{ item: 'ev-2', period: '2026-12-09T14:00:00Z' }}
      />,
    );

    expect(screen.getByTestId('records-period-chip')).toHaveTextContent('Period: 2026-12-09');
    expect(screen.getByTestId('record-provenance-ev-2')).toBeInTheDocument();
    expect(screen.queryByTestId('records-no-matches')).not.toBeInTheDocument();
    expect(screen.getByTestId('record-provenance-detail')).toHaveTextContent('Site visit ISO');

    rerender(
      <StakeholderRecordsTable
        card={card}
        data={data}
        orgName="Acme Cloud"
        initialFilter={{ item: 'ev-2', period: '2099-01-01T00:00:00Z' }}
      />,
    );
    expect(screen.queryByTestId('records-no-matches')).not.toBeInTheDocument();
    expect(screen.getByTestId('record-provenance-detail')).toHaveTextContent('Site visit ISO');
  });
});
