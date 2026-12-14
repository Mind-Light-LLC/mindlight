import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

import { UTILITY_TOOLTIP_DEFAULT_DELAY_MS, UtilityTooltip } from './UtilityTooltip';

const COPY = 'Cash, income, spending, funds, and board-ready reports.';

describe('UtilityTooltip', () => {
  it('defaults the open delay to 400ms (within the 300-500ms band)', () => {
    expect(UTILITY_TOOLTIP_DEFAULT_DELAY_MS).toBe(400);
    expect(UTILITY_TOOLTIP_DEFAULT_DELAY_MS).toBeGreaterThanOrEqual(300);
    expect(UTILITY_TOOLTIP_DEFAULT_DELAY_MS).toBeLessThanOrEqual(500);
  });

  it('opens on keyboard focus of the trigger', async () => {
    const user = userEvent.setup();
    render(
      <UtilityTooltip content={COPY}>
        <button type="button">Finance</button>
      </UtilityTooltip>,
    );
    await user.tab();
    expect(screen.getByRole('button', { name: 'Finance' })).toHaveFocus();
    await waitFor(() => {
      expect(screen.getByRole('tooltip')).toHaveTextContent(COPY);
    });
  });

  it('opens on hover (delayMs=0 to avoid timer flake) and announces via accessible description', async () => {
    const user = userEvent.setup();
    render(
      <UtilityTooltip content={COPY} delayMs={0}>
        <button type="button">Finance</button>
      </UtilityTooltip>,
    );
    const trigger = screen.getByRole('button', { name: 'Finance' });
    await user.hover(trigger);
    await waitFor(() => {
      expect(screen.getByRole('tooltip')).toHaveTextContent(COPY);
    });
    expect(trigger).toHaveAccessibleDescription(COPY);
  });

  it('closes on Escape', async () => {
    const user = userEvent.setup();
    render(
      <UtilityTooltip content={COPY}>
        <button type="button">Finance</button>
      </UtilityTooltip>,
    );
    await user.tab();
    await waitFor(() => {
      expect(screen.getByRole('tooltip')).toBeInTheDocument();
    });
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
  });

  it('renders the bare trigger with no tooltip semantics when content is undefined', () => {
    render(
      <UtilityTooltip content={undefined}>
        <button type="button">Finance</button>
      </UtilityTooltip>,
    );
    const trigger = screen.getByRole('button', { name: 'Finance' });
    expect(trigger).not.toHaveAttribute('aria-describedby');
    expect(trigger).not.toHaveAttribute('data-state');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('renders the bare trigger when content is an empty string', () => {
    render(
      <UtilityTooltip content="">
        <button type="button">Finance</button>
      </UtilityTooltip>,
    );
    expect(screen.getByRole('button', { name: 'Finance' })).not.toHaveAttribute('data-state');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
