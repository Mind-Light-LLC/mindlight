import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { parseFormDescriptor } from '@/lib/formDescriptorV1';
import { FormDescriptorFields, findMissingRequired } from './FormDescriptorFields';

const { descriptor } = parseFormDescriptor({
  title: 'After-school signup',
  fields: [
    { label: 'Student name', type: 'short_text', required: true },
    {
      label: 'Grade',
      type: 'single_select',
      required: true,
      options: [
        { value: '7', label: '7' },
        { value: '8', label: '8' },
      ],
    },
    { label: 'Anything we should know', type: 'long_text', required: false },
  ],
});

describe('FormDescriptorFields', () => {
  it('draws every field the descriptor declares', () => {
    render(
      <FormDescriptorFields
        descriptor={descriptor!}
        answers={{}}
        onChange={() => {}}
        accent="#059669"
      />,
    );

    expect(screen.getByLabelText(/Student name/)).toBeTruthy();
    expect(screen.getByText('Grade')).toBeTruthy();
    expect(screen.getByRole('button', { name: '7' })).toBeTruthy();
  });

  it('reports a choice back under its stable key, not its label', () => {
    // Answers keyed by `key` are what let a label be reworded later without
    // orphaning every answer already collected.
    const onChange = vi.fn();
    render(
      <FormDescriptorFields
        descriptor={descriptor!}
        answers={{}}
        onChange={onChange}
        accent="#059669"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '8' }));
    expect(onChange).toHaveBeenCalledWith('grade', '8');
  });

  it('marks the fields a submit attempt found missing', () => {
    render(
      <FormDescriptorFields
        descriptor={descriptor!}
        answers={{}}
        onChange={() => {}}
        missingKeys={['student_name']}
        accent="#059669"
      />,
    );

    expect(screen.getAllByText(/needed before you can send/)).toHaveLength(1);
  });
});

describe('findMissingRequired', () => {
  it('names required fields left blank and ignores optional ones', () => {
    expect(findMissingRequired(descriptor!, {})).toEqual(['student_name', 'grade']);
  });

  it('treats whitespace as blank', () => {
    expect(findMissingRequired(descriptor!, { student_name: '   ', grade: '7' })).toEqual([
      'student_name',
    ]);
  });

  it('passes a fully answered form', () => {
    expect(findMissingRequired(descriptor!, { student_name: 'M. Alvarez', grade: '7' })).toEqual(
      [],
    );
  });

  it('treats an empty multi-select as unanswered', () => {
    const { descriptor: multi } = parseFormDescriptor({
      title: 'X',
      fields: [
        {
          label: 'Days',
          type: 'multi_select',
          required: true,
          options: [{ value: 'mon', label: 'Mon' }],
        },
      ],
    });

    expect(findMissingRequired(multi!, { days: [] })).toEqual(['days']);
    expect(findMissingRequired(multi!, { days: ['mon'] })).toEqual([]);
  });
});
