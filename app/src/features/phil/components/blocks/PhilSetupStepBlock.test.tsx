import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { workspaceAccent } from '@styles/palette';
import type { PhilSetupStepBlockData as SetupStepBlock } from '@/types/philEnvelope';
import { PhilSetupStepBlock } from './PhilSetupStepBlock';

function block(over: Partial<SetupStepBlock> = {}): SetupStepBlock {
  return {
    kind: 'setup_step',
    stepKey: 'connect_accounting',
    ask: "See this year's numbers, not 2023's.",
    why: 'Your 990 gave us 2023.',
    cost: 'credential',
    actionLabel: 'Connect QuickBooks',
    ...over,
  };
}

describe('PhilSetupStepBlock', () => {
  it('renders the ask and the why as written by Phil, verbatim', () => {
    render(<PhilSetupStepBlock block={block()} onSetupStepAction={vi.fn()} />);
    expect(screen.getByTestId('phil-block-setup-step-ask')).toHaveTextContent(
      "See this year's numbers, not 2023's.",
    );
    expect(screen.getByText('Your 990 gave us 2023.')).toBeInTheDocument();
  });

  it('uses the model-supplied action label rather than a canned one', () => {
    render(<PhilSetupStepBlock block={block()} onSetupStepAction={vi.fn()} />);
    expect(screen.getByTestId('phil-block-setup-step-primary')).toHaveTextContent(
      'Connect QuickBooks',
    );
  });

  it('offers delegation on a credential step', () => {
    render(
      <PhilSetupStepBlock block={block({ cost: 'credential' })} onSetupStepAction={vi.fn()} />,
    );
    expect(screen.getByTestId('phil-block-setup-step-delegate')).toBeInTheDocument();
  });

  it.each(['derived', 'owner_knowledge'] as const)(
    'does NOT offer delegation on a %s step, which nobody else can absorb',
    (cost) => {
      render(<PhilSetupStepBlock block={block({ cost })} onSetupStepAction={vi.fn()} />);
      expect(screen.queryByTestId('phil-block-setup-step-delegate')).toBeNull();
    },
  );

  it('always offers a way out', () => {
    render(<PhilSetupStepBlock block={block({ cost: 'derived' })} onSetupStepAction={vi.fn()} />);
    expect(screen.getByTestId('phil-block-setup-step-defer')).toBeEnabled();
  });

  it.each([
    ['phil-block-setup-step-primary', 'primary'],
    ['phil-block-setup-step-delegate', 'delegate'],
    ['phil-block-setup-step-defer', 'defer'],
  ] as const)('routes %s to the %s action with the block', async (testId, action) => {
    const onSetupStepAction = vi.fn();
    const b = block();
    render(<PhilSetupStepBlock block={b} onSetupStepAction={onSetupStepAction} />);
    await userEvent.click(screen.getByTestId(testId));
    expect(onSetupStepAction).toHaveBeenCalledWith(action, b);
  });

  it('renders the affordances disabled, not hidden, when the host wired no handler', () => {
    // An inert step is a visible bug. A vanished step is a silent one.
    render(<PhilSetupStepBlock block={block()} />);
    expect(screen.getByTestId('phil-block-setup-step-primary')).toBeDisabled();
    expect(screen.getByTestId('phil-block-setup-step-defer')).toBeDisabled();
  });

  it('applies domain accent variables from provider and stepKey', () => {
    render(
      <PhilSetupStepBlock
        block={block({ stepKey: 'connect_accounting', provider: 'quickbooks' })}
        onSetupStepAction={vi.fn()}
      />,
    );
    const el = screen.getByTestId('phil-block-setup-step');
    expect(el).toHaveAttribute('data-accent', 'financials');
    expect(el.style.getPropertyValue('--phil-block-accent')).toBe(workspaceAccent.financials);
  });
});
