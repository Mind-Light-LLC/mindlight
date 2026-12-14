import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TYPE_STEP_MS } from '../lib/useTypewriter';
import DraftWithSources from './DraftWithSources';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('DraftWithSources preview', () => {
  it('supports citation selection and focus without implying a persisted draft', () => {
    render(<DraftWithSources />);
    const citation = screen.getByRole('button', { name: '[2] After-school meals program' });
    fireEvent.click(citation);
    expect(citation).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('source-2').className).toMatch(/sourceLit/);
    fireEvent.focus(screen.getByRole('button', { name: '[3] Audit, FY2025' }));
    expect(screen.getByTestId('source-3').className).toMatch(/sourceLit/);
    expect(screen.queryByRole('tab', { name: 'Requirements' })).toBeNull();
    expect(screen.getByText(/No application is saved or submitted/)).toBeInTheDocument();
  });
  it('replays only the local example text', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    );
    vi.useFakeTimers();
    render(<DraftWithSources />);
    act(() => void vi.advanceTimersByTime(TYPE_STEP_MS * 200));
    expect(screen.getByText(/Community Kitchen served 1,240 households/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Write it again' }));
    expect(screen.queryByText(/Community Kitchen served 1,240 households/)).toBeNull();
  });
});
