import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { findStakeholderRoom } from '@api';
import {
  StakeholderCardStateFrame,
  resolveCardStaleNotice,
  resolveStakeholderCardState,
} from './StakeholderCardStateFrame';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';

describe('StakeholderCardStateFrame', () => {
  it('resolves all 6 visual states without using Date.now() when latestRecordUpdatedAtIso is omitted', () => {
    const card = findStakeholderRoom('foundation', 'drawdowns')!.cards[0];
    const emptyData = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const readyData = {
      ...emptyData,
      isEmpty: false,
      headlineValue: '$64,200',
      citation: { ...emptyData.citation, syncedAtIso: '2026-12-05T20:00:00.000Z' },
    };

    expect(resolveCardStaleNotice(readyData, undefined)).toBeUndefined();
    expect(resolveCardStaleNotice(readyData, '2026-12-05T22:00:00.000Z', vi.fn())).toMatchObject({
      updated: expect.any(String),
    });
    expect(resolveCardStaleNotice(readyData, '2026-12-05T19:00:00.000Z')).toBeUndefined();

    expect(
      resolveStakeholderCardState({
        card,
        data: { ...readyData, cardState: 'loading' },
      }),
    ).toBe('loading');
    expect(
      resolveStakeholderCardState({
        card,
        data: { ...readyData, cardState: 'error' },
      }),
    ).toBe('error');
    expect(
      resolveStakeholderCardState({
        card,
        data: emptyData,
        connectionState: 'not-connected',
      }),
    ).toBe('not-connected');
    expect(
      resolveStakeholderCardState({
        card,
        data: emptyData,
        connectionState: 'not-recorded',
      }),
    ).toBe('empty');
    expect(
      resolveStakeholderCardState({
        card,
        data: readyData,
        stale: { updated: '8:00 PM' },
      }),
    ).toBe('stale');
    expect(resolveStakeholderCardState({ card, data: readyData })).toBe('ready');
  });

  it('renders loading, error retry, not-connected, empty, stale notice, and ready children cleanly', () => {
    const card = findStakeholderRoom('corporate', 'giving')!.cards[0];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);
    const onRetry = vi.fn();

    const { rerender } = render(
      <StakeholderCardStateFrame
        card={card}
        data={{ ...base, cardState: 'loading' }}
        visualState="loading"
      >
        <div>Ready body</div>
      </StakeholderCardStateFrame>,
    );
    expect(screen.getByLabelText(`Loading ${card.title}`)).toBeInTheDocument();

    rerender(
      <StakeholderCardStateFrame
        card={card}
        data={{ ...base, cardState: 'error', errorMessage: 'Connection timed out.' }}
        visualState="error"
        onRetry={onRetry}
      >
        <div>Ready body</div>
      </StakeholderCardStateFrame>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Connection timed out.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(
      <StakeholderCardStateFrame
        card={card}
        data={{ ...base, notConnectedSource: 'Connect QuickBooks Online' }}
        visualState="not-connected"
      >
        <div>Ready body</div>
      </StakeholderCardStateFrame>,
    );
    expect(screen.getByTestId(`empty-door-${card.key}`)).toBeInTheDocument();
    expect(screen.getByTestId(`empty-status-${card.key}`)).toHaveTextContent('Not connected');
    expect(screen.getByTestId(`not-connected-source-${card.key}`)).toHaveTextContent(
      'Connect QuickBooks Online',
    );
    expect(screen.getByText(card.emptyState.heading)).toBeInTheDocument();
    expect(screen.getByText(card.emptyState.sentence)).toBeInTheDocument();
    expect(screen.queryByTestId(`empty-action-${card.key}`)).toBeNull();
    expect(screen.queryByRole('button', { name: card.emptyState.actionLabel })).toBeNull();

    rerender(
      <StakeholderCardStateFrame card={card} data={base} visualState="empty">
        <div>Ready body</div>
      </StakeholderCardStateFrame>,
    );
    expect(screen.getByTestId(`empty-status-${card.key}`)).toHaveTextContent('Not recorded');
    expect(screen.queryByTestId(`not-connected-source-${card.key}`)).toBeNull();
    expect(screen.queryByTestId(`empty-action-${card.key}`)).toBeNull();

    const refresh = vi.fn();
    rerender(
      <StakeholderCardStateFrame
        card={card}
        data={{ ...base, isEmpty: false }}
        visualState="stale"
        stale={{ updated: '8:00 PM', refresh }}
      >
        <div>Stale face body</div>
      </StakeholderCardStateFrame>,
    );
    expect(screen.getByTestId('card-stale')).toHaveTextContent('Last updated 8:00 PM.');
    expect(screen.getByText('Stale face body')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `Refresh ${card.title}` }));
    expect(refresh).toHaveBeenCalledTimes(1);

    rerender(
      <StakeholderCardStateFrame card={card} data={{ ...base, isEmpty: false }} visualState="ready">
        <div>Ready body</div>
      </StakeholderCardStateFrame>,
    );
    expect(screen.queryByTestId('card-stale')).toBeNull();
    expect(screen.getByText('Ready body')).toBeInTheDocument();
  });
});
