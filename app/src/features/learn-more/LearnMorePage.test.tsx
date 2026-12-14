import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LearnMorePage } from './LearnMorePage';

vi.mock('framer-motion', async () => {
  const actual = await vi.importActual<typeof import('framer-motion')>('framer-motion');
  return { ...actual, useReducedMotion: () => true };
});

function renderPage() {
  return render(
    <MemoryRouter>
      <LearnMorePage />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('LearnMorePage', () => {
  it('renders the hero with both doors', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain(
      'Your data in one place.',
    );
    const tryIt = screen.getAllByRole('link', { name: /try it/i });
    expect(tryIt[0].getAttribute('href')).toBe('/login');
    const map = screen.getAllByRole('link', { name: /explore the giving map/i });
    expect(map[0].getAttribute('href')).toBe('/map');
  });

  it('shows a finished Phil run under reduced motion', () => {
    renderPage();
    const card = screen.getByTestId('learn-more-phil-card');
    expect(within(card).getByText('Q3 board report, 8 pages')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: /example 2/i }));
    expect(within(card).getByText('Nothing sends until you say so.')).toBeTruthy();
  });

  it('swaps the three numbers when the role changes', () => {
    renderPage();
    const panel = screen.getByTestId('learn-more-role-panel');
    expect(within(panel).getByText('Months of cash')).toBeTruthy();
    expect(within(panel).getByText('Example numbers')).toBeTruthy();

    const dev = screen.getByRole('tab', { name: 'Development' });
    fireEvent.click(dev);
    expect(dev.getAttribute('aria-selected')).toBe('true');
    expect(within(panel).getByText('Revenue to goal')).toBeTruthy();
    expect(within(panel).getByText('Lapsed donors')).toBeTruthy();
    expect(within(panel).queryByText('Months of cash')).toBeNull();

    fireEvent.keyDown(dev, { key: 'ArrowRight' });
    const programs = screen.getByRole('tab', { name: 'Program director' });
    expect(programs.getAttribute('aria-selected')).toBe('true');
    expect(within(panel).getByText('People served')).toBeTruthy();
    expect(within(panel).getByText('Grant money left')).toBeTruthy();
  });

  it('switches a task between suggest, approve and auto', () => {
    renderPage();
    const task = screen.getByTestId('learn-more-task-thank-yous');
    expect(within(task).getByText('Suggest: Phil drafts, you send.')).toBeTruthy();

    fireEvent.click(within(task).getByRole('radio', { name: 'Approve' }));
    expect(within(task).getByRole('radio', { name: 'Approve' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(within(task).getByText('Approve: Phil acts after one click.')).toBeTruthy();

    fireEvent.click(within(task).getByRole('radio', { name: 'Auto' }));
    expect(
      within(task).getByText(
        'Auto: Phil acts within your limits. Anything that sends or spends waits for you.',
      ),
    ).toBeTruthy();
  });

  it('opens the cited record from the answer', () => {
    renderPage();
    const cite = screen.getByRole('button', { name: /grant record/i });
    expect(cite.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(cite);
    expect(cite.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Youth program grant, example record')).toBeTruthy();
  });
});
