import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { PhilToolInventoryBlock as PhilToolInventoryBlockData } from '@/types/philEnvelope';
import { PhilToolInventoryBlock } from './PhilToolInventoryBlock';

const block: PhilToolInventoryBlockData = {
  kind: 'tool_inventory',
  stepKey: 'connect_donor_crm',
  ask: 'Which of these do you use?',
  why: 'It tells me which rungs are worth raising at all.',
  options: [
    { key: 'bloomerang', label: 'Bloomerang' },
    { key: 'quickbooks', label: 'QuickBooks' },
    { key: 'sometool', label: 'Some Tool' },
  ],
  actionLabel: 'That is everything',
  noneLabel: 'None of these',
};

describe('PhilToolInventoryBlock', () => {
  it('selects more than one, which is the whole point of the block', () => {
    const onSubmit = vi.fn();
    render(<PhilToolInventoryBlock block={block} onToolInventorySubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /Bloomerang/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /QuickBooks/ }));

    expect(screen.getByRole('checkbox', { name: /Bloomerang/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('checkbox', { name: /QuickBooks/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'That is everything' }));
    expect(onSubmit).toHaveBeenCalledWith(['bloomerang', 'quickbooks'], block);
  });

  it('toggles a selection back off', () => {
    const onSubmit = vi.fn();
    render(<PhilToolInventoryBlock block={block} onToolInventorySubmit={onSubmit} />);

    const pill = screen.getByRole('checkbox', { name: /Bloomerang/ });
    fireEvent.click(pill);
    fireEvent.click(pill);
    expect(pill).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(screen.getByRole('checkbox', { name: /QuickBooks/ }));
    fireEvent.click(screen.getByRole('button', { name: 'That is everything' }));
    expect(onSubmit).toHaveBeenCalledWith(['quickbooks'], block);
  });

  it('sends an EMPTY selection for "none of these", which is an answer not a cancel', () => {
    const onSubmit = vi.fn();
    render(<PhilToolInventoryBlock block={block} onToolInventorySubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: 'None of these' }));
    expect(onSubmit).toHaveBeenCalledWith([], block);
  });

  it('cannot submit an empty selection through the primary affordance', () => {
    const onSubmit = vi.fn();
    render(<PhilToolInventoryBlock block={block} onToolInventorySubmit={onSubmit} />);

    const submit = screen.getByRole('button', { name: 'That is everything' });
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits once, so a double tap cannot send the answer twice', () => {
    const onSubmit = vi.fn();
    render(<PhilToolInventoryBlock block={block} onToolInventorySubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('checkbox', { name: /Bloomerang/ }));
    const submit = screen.getByRole('button', { name: 'That is everything' });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('renders read-only rather than hidden when the host wired no handler', () => {
    render(<PhilToolInventoryBlock block={block} />);
    // The ask still shows: an inert question beats silently swallowing it.
    expect(screen.getByText('Which of these do you use?')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /Bloomerang/ })).toBeDisabled();
  });

  it('draws a brand mark for a catalogued key and a monogram for an unknown one', () => {
    const { container } = render(<PhilToolInventoryBlock block={block} />);
    // quickbooks has a real asset; sometool has none and must still render.
    const img = container.querySelector('img[src="/logos/integrations/quickbooks.svg"]');
    expect(img).toBeTruthy();
    expect(container.querySelector('img[src="/logos/integrations/sometool.svg"]')).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Some Tool/ })).toBeTruthy();
  });

  it('omits the none affordance when the producer did not offer one', () => {
    const { noneLabel: _drop, ...withoutNone } = block;
    render(<PhilToolInventoryBlock block={withoutNone} onToolInventorySubmit={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'None of these' })).toBeNull();
  });
});
