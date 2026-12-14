import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import DonorsToday from './DonorsToday';

describe('DonorsToday preview', () => {
  it('switches example worklists while unsupported writes remain disabled', () => {
    render(<DonorsToday />);
    expect(screen.getByRole('article', { name: 'Maria Chen' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reaching out · 2' }));
    expect(screen.queryByRole('article', { name: 'Maria Chen' })).toBeNull();
    expect(screen.getByRole('article', { name: 'Tarvinder Singh' })).toBeInTheDocument();
    for (const button of screen.getAllByRole('button', { name: 'Check in' }))
      expect(button).toBeDisabled();
    for (const name of [
      'Upload donation records',
      'Add a donor by hand',
      'Ask Phil what stands out',
    ])
      expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.queryByRole('tablist')).toBeNull();
  });
});
