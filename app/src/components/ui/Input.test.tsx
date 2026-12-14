import type { ChangeEvent } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Input from './Input';

describe('Input', () => {
  it('renders a label associated to the field via a generated id', () => {
    render(<Input label="Email" />);
    const input = screen.getByLabelText('Email');
    expect(input.tagName).toBe('INPUT');
    expect(input).toHaveAttribute('id');
  });

  it('forwards standard input props (value, placeholder, type)', () => {
    render(
      <Input label="Name" value="Ada" placeholder="Your name" type="text" onChange={() => {}} />,
    );
    const input = screen.getByLabelText('Name') as HTMLInputElement;
    expect(input.value).toBe('Ada');
    expect(input).toHaveAttribute('placeholder', 'Your name');
    expect(input).toHaveAttribute('type', 'text');
  });

  it('calls onChange with the native event when typed into', () => {
    let seenValue = '';
    const onChange = vi.fn((e: ChangeEvent<HTMLInputElement>) => {
      seenValue = e.target.value;
    });
    render(<Input label="Search" value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'abc' } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(seenValue).toBe('abc');
  });

  it('shows a visible required asterisk and marks the field required', () => {
    render(<Input label="Org name" required />);
    expect(screen.getByText('*')).toBeInTheDocument();
    expect(screen.getByLabelText(/org name/i)).toBeRequired();
  });

  it('renders an error message and sets aria-invalid', () => {
    render(<Input label="Amount" error="Must be positive." />);
    expect(screen.getByText(/must be positive/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Amount')).toHaveAttribute('aria-invalid', 'true');
  });

  it('renders helper text when there is no error', () => {
    render(<Input label="Phone" helperText="Include country code." />);
    expect(screen.getByText(/include country code/i)).toBeInTheDocument();
  });

  it('disables the field and applies disabled styling', () => {
    render(<Input label="Locked" disabled />);
    expect(screen.getByLabelText('Locked')).toBeDisabled();
  });
});
