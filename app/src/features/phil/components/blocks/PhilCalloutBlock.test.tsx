import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilCalloutBlock } from './PhilCalloutBlock';
import type { PhilCalloutBlock as PhilCalloutBlockData } from '@/types/philEnvelope';

describe('PhilCalloutBlock', () => {
  it('renders a tip callout with its body and conveys the tone to assistive tech (not color only)', () => {
    const block: PhilCalloutBlockData = {
      kind: 'callout',
      tone: 'tip',
      body: 'Add a citation to strengthen this.',
    };
    render(<PhilCalloutBlock block={block} />);
    const note = screen.getByRole('note');
    expect(note).toHaveAttribute('aria-label', 'Tip');
    expect(note).toHaveTextContent('Add a citation to strengthen this.');
    expect(screen.getByTestId('phil-block-callout-heading')).toHaveTextContent('Tip');
  });

  it('renders a warning callout as an alert role with the title in the label', () => {
    const block: PhilCalloutBlockData = {
      kind: 'callout',
      tone: 'warning',
      title: 'Heads up',
      body: 'Deadline soon.',
    };
    render(<PhilCalloutBlock block={block} />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveAttribute('aria-label', 'Warning: Heads up');
    expect(alert).toHaveAttribute('data-callout-tone', 'warning');
  });

  it('renders an info callout', () => {
    const block: PhilCalloutBlockData = { kind: 'callout', tone: 'info', body: 'Context here.' };
    render(<PhilCalloutBlock block={block} />);
    const note = screen.getByRole('note');
    expect(note).toHaveAttribute('data-callout-tone', 'info');
    expect(note).toHaveTextContent('Context here.');
  });

  it('renders block.citations inside the note', () => {
    const block: PhilCalloutBlockData = {
      kind: 'callout',
      tone: 'info',
      body: 'Grounded in your ledger.',
      citations: [
        {
          kind: 'ledger',
          table: 'nonprofit_mission',
          rowId: 'm1',
          sourceClass: 'verified_internal',
        },
      ],
    };
    render(<PhilCalloutBlock block={block} />);
    expect(screen.getByTestId('phil-block-citations')).toBeInTheDocument();
    expect(screen.getByText('Organization mission')).toBeInTheDocument();
  });

  it('renders the human-only block tone with its title and the people who can do it', () => {
    const block: PhilV3CalloutBlock = {
      kind: 'callout',
      tone: 'block',
      title: "Phil can't send refunds",
      body: 'Moving money back to a donor is **only for people**.',
      who: [
        { name: 'Dev Patel', role: 'Finance director', profileId: 'p-dev' },
        { name: 'Ana Ruiz' },
      ],
      where: 'in Stripe',
      reasonCode: 'refund_gift',
    };
    render(<PhilCalloutBlock block={block} />);
    const note = screen.getByRole('note');
    expect(note).toHaveAttribute(
      'aria-label',
      "Only a person can do this: Phil can't send refunds",
    );
    expect(note).toHaveAttribute('data-callout-tone', 'block');
    expect(note).toHaveAttribute('data-reason-code', 'refund_gift');
    expect(screen.getByTestId('phil-block-callout-heading')).toHaveTextContent(
      "Phil can't send refunds",
    );
    expect(screen.getByTestId('phil-block-callout-handoff')).toHaveTextContent(
      'Who can do this in Stripe',
    );
    const people = screen.getAllByTestId('phil-block-callout-person');
    expect(people).toHaveLength(2);
    expect(people[0]).toHaveTextContent('Dev PatelFinance director');
    expect(people[0]).toHaveAttribute('data-profile-id', 'p-dev');
    expect(people[1]).toHaveTextContent('Ana Ruiz');
    // The card names who can act; it never offers to do the act itself.
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('drops malformed people and a bad reason code without crashing', () => {
    const block = {
      kind: 'callout',
      tone: 'block',
      body: 'Only people can refund.',
      who: [null, { name: '' }, { role: 'Treasurer' }, 'Dev', { name: 'Dev Patel', role: 7 }],
      where: 42,
      reasonCode: 'Not A Code!',
    } as unknown as PhilV3CalloutBlock;
    render(<PhilCalloutBlock block={block} />);
    const people = screen.getAllByTestId('phil-block-callout-person');
    expect(people).toHaveLength(1);
    expect(people[0]).toHaveTextContent('Dev Patel');
    expect(screen.getByTestId('phil-block-callout-handoff')).toHaveTextContent('Who can do this');
    expect(screen.getByRole('note')).not.toHaveAttribute('data-reason-code');
    expect(screen.getByTestId('phil-block-callout-heading')).toHaveTextContent(
      'Only a person can do this',
    );
  });

  it('says someone with approval rights can do it when no one is named', () => {
    const block: PhilV3CalloutBlock = {
      kind: 'callout',
      tone: 'block',
      body: 'Phil does not move money.',
      where: 'in Stripe',
    };
    render(<PhilCalloutBlock block={block} />);
    expect(screen.getByTestId('phil-block-callout-handoff')).toHaveTextContent(
      'Someone with approval rights can do this in Stripe.',
    );
    expect(screen.queryByTestId('phil-block-callout-person')).toBeNull();
  });

  it('keeps hand-off fields off the other tones and renders an unknown tone as info', () => {
    const tip = {
      kind: 'callout',
      tone: 'tip',
      body: 'A tip.',
      who: [{ name: 'Dev Patel' }],
    } as PhilV3CalloutBlock;
    const { rerender } = render(<PhilCalloutBlock block={tip} />);
    expect(screen.queryByTestId('phil-block-callout-handoff')).toBeNull();
    const odd = { kind: 'callout', tone: 'shout', body: 'Hello.' } as unknown as PhilV3CalloutBlock;
    rerender(<PhilCalloutBlock block={odd} />);
    expect(screen.getByRole('note')).toHaveAttribute('data-callout-tone', 'info');
  });
});
