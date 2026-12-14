import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardActionFormSheet } from './CardActionFormSheet';
import type { CardActionFieldSpec, CardActionSpec } from './cardActionTypes';

afterEach(() => {
  cleanup();
});

const SAMPLE_FIELDS: readonly CardActionFieldSpec[] = [
  { key: 'title', label: 'Grant title', kind: 'text', defaultValue: 'Youth Lab' },
  { key: 'amount', label: 'Amount USD', kind: 'number', defaultValue: '25000' },
  {
    key: 'tier',
    label: 'Tier',
    kind: 'select',
    defaultValue: 'general',
    options: [
      { value: 'general', label: 'General' },
      { value: 'restricted', label: 'Restricted' },
    ],
  },
];

const SAMPLE_ACTION: CardActionSpec = {
  id: 'stage-grant',
  cardKey: 'grant-pipeline',
  label: 'Stage grant',
  variant: 'primary',
  importantTaskKind: 'grant_submission',
  fields: SAMPLE_FIELDS,
  buildEnvelope: () => ({
    title: 'Stage grant',
    subtitle: 'Review staged grant',
    confirmLabel: 'Confirm',
    authorityTier: 'Approve',
    beforeSummary: 'Draft',
    afterSummary: 'Staged',
    fields: [],
  }),
  execute: async () => ({ ok: true, summary: 'Staged' }),
};

describe('CardActionFormSheet', () => {
  it('renders text, number, and accessible radiogroup fields and fires change/submit/cancel callbacks', () => {
    const onChangeField = vi.fn();
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    const onCancel = vi.fn();

    render(
      <CardActionFormSheet
        action={SAMPLE_ACTION}
        fields={SAMPLE_FIELDS}
        values={{ title: 'Youth Lab', amount: '25000', tier: 'general' }}
        onChangeField={onChangeField}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );

    fireEvent.change(screen.getByLabelText('Grant title'), { target: { value: 'STEM Hub' } });
    expect(onChangeField).toHaveBeenCalledWith('title', 'STEM Hub');

    fireEvent.click(screen.getByRole('radio', { name: 'Restricted' }));
    expect(onChangeField).toHaveBeenCalledWith('tier', 'restricted');

    fireEvent.click(screen.getByTestId('card-action-form-continue'));
    expect(onSubmit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('card-action-form-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
