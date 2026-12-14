import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import MoneyFlowBand, { flowColumns } from './MoneyFlowBand';
import { buildMoneyFlow } from '../../utils/moneyFlowModel';

/**
 * The states are the point. An empty finance workspace is what 628 of 630
 * organisations see, so "nothing recorded" and "nothing connected" being
 * visibly different sentences is the behaviour worth pinning (DR-006).
 */

const populated = () =>
  buildMoneyFlow({
    inflows: [
      {
        channelKey: 'grants',
        channelLabel: 'Grants',
        restriction: 'restricted',
        amountUsd: 412,
      },
      {
        channelKey: 'online',
        channelLabel: 'Online giving',
        restriction: 'unrestricted',
        amountUsd: 140,
      },
    ],
    outflows: [
      { restriction: 'restricted', fn: 'program', amountUsd: 371 },
      { restriction: 'unrestricted', fn: 'management', amountUsd: 98 },
    ],
    balancesKnown: true,
  });

const renderBand = (model: ReturnType<typeof buildMoneyFlow>, onOpen = vi.fn()) => {
  render(<MoneyFlowBand model={model} onOpen={onOpen} />);
  return onOpen;
};

describe('MoneyFlowBand states', () => {
  it('says nothing is connected when nothing was read, and does not claim the org has no money', () => {
    renderBand(buildMoneyFlow({ inflows: [], outflows: [], balancesKnown: false }));
    expect(screen.getByTestId('money-flow-not-connected')).toBeInTheDocument();
    expect(screen.queryByTestId('money-flow-band')).not.toBeInTheDocument();
  });

  it('says nothing is recorded only when the sources answered nothing', () => {
    renderBand(buildMoneyFlow({ inflows: [], outflows: [], balancesKnown: true }));
    expect(screen.getByTestId('money-flow-empty')).toBeInTheDocument();
  });

  it('renders empty and not-connected as different surfaces', () => {
    const { unmount } = render(
      <MoneyFlowBand
        model={buildMoneyFlow({ inflows: [], outflows: [], balancesKnown: false })}
        onOpen={vi.fn()}
      />,
    );
    const notConnected = screen.getByTestId('money-flow-not-connected').textContent;
    unmount();

    render(
      <MoneyFlowBand
        model={buildMoneyFlow({ inflows: [], outflows: [], balancesKnown: true })}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('money-flow-empty').textContent).not.toBe(notConnected);
  });

  it('reports a failed read as an error rather than as an empty workspace', () => {
    renderBand(
      buildMoneyFlow({ inflows: [], outflows: [], balancesKnown: true, readFailed: true }),
    );
    expect(screen.getByTestId('money-flow-error')).toBeInTheDocument();
    expect(screen.queryByTestId('money-flow-empty')).not.toBeInTheDocument();
  });
});

describe('MoneyFlowBand doors', () => {
  it('draws the flow when there is money to draw', () => {
    renderBand(populated());
    expect(screen.getByTestId('money-flow-band')).toBeInTheDocument();
    expect(screen.getByText(/in,/)).toBeInTheDocument();
  });

  it('makes every band a labelled, keyboard-reachable door', async () => {
    const onOpen = renderBand(populated());
    const grants = screen.getByRole('button', { name: /Grants/ });

    await userEvent.click(grants);
    expect(onOpen).toHaveBeenCalledWith('income');

    // Bands are SVG groups, so Enter and Space are wired by hand.
    const programs = screen.getByRole('button', { name: /Programs/ });
    programs.focus();
    await userEvent.keyboard('{Enter}');
    expect(onOpen).toHaveBeenCalledWith('spending');
  });

  it('sends a restriction band to Funds, which is where the class is set', async () => {
    const onOpen = renderBand(populated());
    await userEvent.click(screen.getByRole('button', { name: /Donor restricted/ }));
    expect(onOpen).toHaveBeenCalledWith('funds');
  });

  it('describes the whole figure for a reader who cannot see it', () => {
    renderBand(populated());
    const svg = screen.getByRole('img');
    expect(svg.getAttribute('aria-label')).toMatch(/Grants/);
    expect(svg.getAttribute('aria-label')).toMatch(/Donor restricted/);
    expect(svg.getAttribute('aria-label')).toMatch(/Programs/);
  });

  it('names money whose restriction nobody recorded, instead of calling it unrestricted', () => {
    renderBand(
      buildMoneyFlow({
        inflows: [
          {
            channelKey: 'mail',
            channelLabel: 'Checks and cash',
            restriction: 'unknown',
            amountUsd: 250,
          },
        ],
        outflows: [],
        balancesKnown: true,
      }),
    );
    expect(screen.getByRole('button', { name: /Restriction not recorded/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Unrestricted/ })).not.toBeInTheDocument();
  });
});

describe('MoneyFlowBand · the coding backlog', () => {
  it('sends "Not yet coded" to the Inbox that clears it, not to Spending', async () => {
    const onOpen = vi.fn();
    render(
      <MoneyFlowBand
        model={buildMoneyFlow({
          inflows: [],
          outflows: [{ restriction: 'unknown', fn: 'unclassified', amountUsd: 120 }],
          balancesKnown: true,
        })}
        onOpen={onOpen}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: /Not yet coded/ }));
    expect(onOpen).toHaveBeenCalledWith('inbox');
  });
});

/**
 * Sized in pixels (2026-09-14). The figure used to be a viewBox scaled to the
 * viewport, which made it 700px tall on a wide monitor with nothing beside it.
 * Now the height is fixed and the columns are placed for the measured width,
 * with label gutters that never shrink below what a 12px label needs.
 */
describe('MoneyFlowBand geometry', () => {
  it('draws at a fixed height, and at the 960 fallback width where nothing can measure it', () => {
    renderBand(populated());
    const svg = screen.getByRole('img');
    expect(svg.getAttribute('height')).toBe('264');
    expect(svg.getAttribute('viewBox')).toBe('0 0 960 264');
  });

  it('keeps the label gutters between 140 and 180px and centres the fund column', () => {
    const narrow = flowColumns(500);
    expect(narrow.sourcesX).toBe(140);
    expect(narrow.usesX).toBe(360);

    const wide = flowColumns(2000);
    expect(wide.sourcesX).toBe(180);
    expect(wide.usesX).toBe(1820);

    const mid = flowColumns(900);
    expect(mid.sourcesX).toBe(162);
    // The 56px fund column sits halfway between the two outer columns.
    expect(mid.fundsX + 28).toBe(Math.round((mid.sourcesX + mid.usesX) / 2));
  });
});
