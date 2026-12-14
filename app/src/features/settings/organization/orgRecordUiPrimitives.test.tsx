import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChipList, ProvChip } from './orgRecordUiPrimitives';

describe('orgRecordUiPrimitives', () => {
  afterEach(cleanup);

  it('renders Provided chip and updates items on Add and Remove', () => {
    const onSave = vi.fn().mockResolvedValue(true);
    const row = {
      id: '1',
      nonprofit_id: 'np-1',
      field_key: 'identity.legal_form',
      value_scalar: 'CA',
      valid_from: '2024',
      valid_to: null,
      recorded_at: '2024',
      source_system: 'mindlight',
      provided_or_inferred: 'provided',
      verification_level: 'L1',
      superseded_by: null,
      supersession_reason: null,
    };
    render(
      <>
        <ProvChip row={row} />
        <ChipList id="c" lbl="Tags" items={['Arts']} ph="Tag" ed busy={false} onSave={onSave} />
      </>,
    );
    expect(screen.getByText('Provided')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Arts' }));
    expect(onSave).toHaveBeenCalledWith([]);
    fireEvent.change(screen.getByLabelText('Tags'), { target: { value: 'Youth' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(onSave).toHaveBeenCalledWith(['Arts', 'Youth']);
  });
});
