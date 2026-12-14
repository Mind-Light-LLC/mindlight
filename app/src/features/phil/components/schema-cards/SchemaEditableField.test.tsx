import { fireEvent, render, screen } from '@testing-library/react';
import { pickCalendarDate } from '@components/ui/pickCalendarDate';
import { describe, expect, it, vi } from 'vitest';
import type { PhilCardField } from '@/types/philEnvelope';
import {
  SchemaEditableField,
  schemaInputStyle,
  type SchemaEditableFieldProps,
} from './SchemaEditableField';

describe('SchemaEditableField', () => {
  it('exposes declared token input styling with full width', () => {
    expect(schemaInputStyle.width).toBe('100%');
    expect(schemaInputStyle.border).toContain('var(--ml-color-border-strong)');
    expect(schemaInputStyle.color).toBe('var(--ml-color-text-primary)');
  });

  it('renders text and date inputs, links labels via htmlFor, and marks required fields', () => {
    const onChange = vi.fn();
    const textField: PhilCardField = {
      key: 'payee',
      label: 'Payee Name',
      type: 'text',
      required: true,
    };
    const dateField: PhilCardField = {
      key: 'dueDate',
      label: 'Due Date',
      type: 'date',
      required: false,
    };

    render(
      <>
        <SchemaEditableField
          cardId="card-1"
          field={textField}
          value="Harbor Housing"
          onChange={onChange}
        />
        <SchemaEditableField
          cardId="card-1"
          field={dateField}
          value="2026-12-15"
          onChange={onChange}
        />
      </>,
    );

    const payeeInput = screen.getByLabelText(/Payee Name/);
    expect(payeeInput).toHaveAttribute('id', 'phil-schema-card-1-payee');
    expect(payeeInput).toHaveAttribute('type', 'text');
    expect(payeeInput).toHaveValue('Harbor Housing');
    expect(screen.getByText('*')).toBeInTheDocument();

    const dateInput = screen.getByLabelText('Due Date');
    expect(dateInput).toHaveAttribute('id', 'phil-schema-card-1-dueDate');
    expect(dateInput).toHaveAttribute('type', 'button');
    expect(dateInput).toHaveTextContent(/Dec\s+15,\s+2026/);

    fireEvent.change(payeeInput, { target: { value: 'Bay Area Legal Aid' } });
    expect(onChange).toHaveBeenCalledWith('payee', 'Bay Area Legal Aid');

    pickCalendarDate(dateInput, '2027-01-10');
    expect(onChange).toHaveBeenCalledWith('dueDate', '2027-01-10');
  });

  it('parses numeric input values, preserves zero, and clears empty strings cleanly', () => {
    const onChange = vi.fn();
    const amountField: PhilCardField = {
      key: 'amount',
      label: 'Grant Amount',
      type: 'number',
      required: true,
    };

    const { rerender } = render(
      <SchemaEditableField cardId="num-1" field={amountField} value={1250} onChange={onChange} />,
    );

    const input = screen.getByTestId('schema-card-field-amount');
    expect(input).toHaveAttribute('type', 'number');
    expect(input).toHaveValue(1250);

    fireEvent.change(input, { target: { value: '0' } });
    expect(onChange).toHaveBeenCalledWith('amount', 0);

    fireEvent.change(input, { target: { value: '2450.75' } });
    expect(onChange).toHaveBeenCalledWith('amount', 2450.75);

    fireEvent.change(input, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith('amount', '');

    rerender(
      <SchemaEditableField
        cardId="num-1"
        field={amountField}
        value={1250}
        disabled
        onChange={onChange}
      />,
    );
    expect(screen.getByTestId('schema-card-field-amount')).toBeDisabled();
  });

  it('renders textarea controls, normalizes boolean values to empty text, and emits edits', () => {
    const onChange = vi.fn();
    const notesField: PhilCardField = {
      key: 'notes',
      label: 'Case Notes',
      type: 'textarea',
    };

    const props: SchemaEditableFieldProps = {
      cardId: 'txt-1',
      field: notesField,
      value: true,
      onChange,
    };
    const { rerender } = render(<SchemaEditableField {...props} />);

    const textarea = screen.getByTestId('schema-card-field-notes');
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea).toHaveValue('');

    fireEvent.change(textarea, { target: { value: 'Verified household lease terms.' } });
    expect(onChange).toHaveBeenCalledWith('notes', 'Verified household lease terms.');

    rerender(
      <SchemaEditableField
        cardId="txt-1"
        field={notesField}
        value="Locked note"
        disabled
        onChange={onChange}
      />,
    );
    expect(screen.getByTestId('schema-card-field-notes')).toBeDisabled();
    expect(screen.getByTestId('schema-card-field-notes')).toHaveValue('Locked note');
  });

  it('renders CustomSelect options, handles selection callbacks, and tolerates missing options', () => {
    const onChange = vi.fn();
    const selectField: PhilCardField = {
      key: 'program',
      label: 'Target Program',
      type: 'select',
      options: ['Housing Stability', 'Rapid Rehousing', 'Legal Aid'],
    };

    const { unmount } = render(
      <SchemaEditableField
        cardId="sel-1"
        field={selectField}
        value="Housing Stability"
        onChange={onChange}
      />,
    );

    const trigger = screen.getByTestId('schema-card-field-program');
    expect(trigger).toHaveAttribute('role', 'combobox');
    expect(trigger).toHaveTextContent('Housing Stability');

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Rapid Rehousing' }));
    expect(onChange).toHaveBeenCalledWith('program', 'Rapid Rehousing');
    unmount();

    const emptySelectField: PhilCardField = {
      key: 'emptyOpt',
      label: 'Optional Bucket',
      type: 'select',
    };
    render(
      <SchemaEditableField
        cardId="sel-2"
        field={emptySelectField}
        value=""
        disabled
        onChange={onChange}
      />,
    );
    const disabledTrigger = screen.getByTestId('schema-card-field-emptyOpt');
    expect(disabledTrigger).toBeDisabled();
  });

  it('renders Checkbox controls, strictly checks boolean true, and toggles state', () => {
    const onChange = vi.fn();
    const checkboxField: PhilCardField = {
      key: 'expedited',
      label: 'Expedited Review',
      type: 'checkbox',
    };

    const { rerender } = render(
      <SchemaEditableField cardId="chk-1" field={checkboxField} value="true" onChange={onChange} />,
    );

    const checkbox = screen.getByTestId('schema-card-field-expedited');
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);
    expect(onChange).toHaveBeenCalledWith('expedited', true);

    rerender(
      <SchemaEditableField cardId="chk-1" field={checkboxField} value={true} onChange={onChange} />,
    );
    expect(screen.getByTestId('schema-card-field-expedited')).toBeChecked();

    fireEvent.click(screen.getByTestId('schema-card-field-expedited'));
    expect(onChange).toHaveBeenCalledWith('expedited', false);

    rerender(
      <SchemaEditableField
        cardId="chk-1"
        field={checkboxField}
        value={false}
        disabled
        onChange={onChange}
      />,
    );
    expect(screen.getByTestId('schema-card-field-expedited')).toBeDisabled();
  });
});
