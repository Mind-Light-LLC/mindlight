import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import SignOffControl from './SignOffControl';

describe('SignOffControl', () => {
  it('submits the chosen role, decision, and trimmed note', () => {
    const onSubmit = vi.fn();
    render(<SignOffControl canSignOff saving={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByLabelText('Reviewer role'));
    fireEvent.click(screen.getByText('Program'));
    fireEvent.click(screen.getByLabelText('Decision'));
    fireEvent.click(screen.getByText('Request changes'));
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: '  needs work  ' } });
    fireEvent.submit(screen.getByRole('form', { name: /Record a sign-off/i }));
    expect(onSubmit).toHaveBeenCalledWith({
      reviewerRole: 'program',
      decision: 'changes_requested',
      note: 'needs work',
    });
  });

  it('does not submit and shows an advisory note when the member cannot sign off', () => {
    const onSubmit = vi.fn();
    render(<SignOffControl canSignOff={false} saving={false} onSubmit={onSubmit} />);
    expect(screen.getByRole('button', { name: /Record sign-off/i })).toBeDisabled();
    expect(screen.getByRole('note')).toBeInTheDocument();
    fireEvent.submit(screen.getByRole('form', { name: /Record a sign-off/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not submit while saving', () => {
    const onSubmit = vi.fn();
    render(<SignOffControl canSignOff saving onSubmit={onSubmit} />);
    fireEvent.submit(screen.getByRole('form', { name: /Record a sign-off/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
