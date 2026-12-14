import { describe, expect, it } from 'vitest';
import { inferColumnAudience, inferColumnType, inferSheetColumn } from './columnInference';

describe('columnInference', () => {
  it('assigns sensitive header defaults using the four live viewer scopes', () => {
    expect(inferColumnAudience('Name')).toBe('all_allowed');
    expect(inferColumnAudience('Units open')).toBe('all_allowed');
    expect(inferColumnAudience('Phone')).toBe('staff_and_up');
    expect(inferColumnAudience('Email address')).toBe('staff_and_up');
    expect(inferColumnAudience('Household Income')).toBe('staff_and_up');
    expect(inferColumnAudience('Notes')).toBe('directors_and_up');
    expect(inferColumnAudience('Case Diagnosis')).toBe('directors_and_up');
    expect(inferColumnAudience('SSN')).toBe('leadership_only');
    expect(inferColumnAudience('Staff Salary')).toBe('leadership_only');
  });

  it('infers Phone, Number, Date, Choice, Long text, and Text', () => {
    expect(
      inferColumnType('Phone', ['(510) 555-0101', '510-555-0102', '+1 510 555 0103']).type,
    ).toBe('phone');

    expect(inferColumnType('Units open', ['4', '3', '2', '0', '12']).type).toBe('number');

    expect(inferColumnType('Last contact', ['2026-10-01', '2026-10-14', '2026-11-02']).type).toBe(
      'date',
    );

    const choice = inferColumnType('Status', [
      'Active',
      'Paused',
      'Active',
      'Do not use',
      'Active',
    ]);
    expect(choice.type).toBe('choice');
    expect(choice.choiceOptions).toEqual(['Active', 'Paused', 'Do not use']);

    const longNote = 'A'.repeat(95);
    expect(inferColumnType('Notes', [longNote, `${longNote} more`]).type).toBe('long_text');

    expect(inferColumnType('Name', ['Oakwood LLC', 'Harbor View', 'Bay St Homes']).type).toBe(
      'text',
    );
  });

  it('combines inferred type and audience in inferSheetColumn', () => {
    const col = inferSheetColumn('Phone', ['510-555-0199', '510-555-0144']);
    expect(col).toEqual({
      header: 'Phone',
      type: 'phone',
      audience: 'staff_and_up',
    });
  });
});
