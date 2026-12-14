import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeveloperDocsPage } from './index';
import { PROBLEM_TYPES } from './docsContent';
import { API_REFERENCE } from './reference.generated';

/** Every problem type the API can return (supabase/functions/api/lib/problem.ts). */
const BUILT_PROBLEM_TYPES = [
  'not-enabled',
  'not-found',
  'method-not-allowed',
  'bad-request',
  'unauthorized',
  'forbidden',
  'rate-limited',
  'capability-refused',
  'unavailable',
  'payload-too-large',
  'internal',
];

function renderAt(path = '/developers') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DeveloperDocsPage />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('DeveloperDocsPage', () => {
  it('renders every section with the public base URL', () => {
    const { container } = renderAt();
    for (const id of [
      'overview',
      'quickstart',
      'authentication',
      'errors',
      'rate-limits',
      'reference',
    ]) {
      expect(container.querySelector(`section#${id}`)).not.toBeNull();
    }
    expect(screen.getByRole('heading', { level: 1, name: 'Mind Light API' })).toBeInTheDocument();
    expect(screen.getAllByText('https://api.mindlight.studio/v1').length).toBeGreaterThan(0);
    expect(container.textContent).toContain('curl https://api.mindlight.studio/v1/me');
  });

  it('documents every built route and none of the unbuilt draft surface', () => {
    const { container } = renderAt();
    const ops = API_REFERENCE.flatMap((g) => g.operations);
    for (const op of ops) expect(container.querySelector(`#${op.id}`)).not.toBeNull();
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/Idempotency-Key/i);
    expect(text).not.toMatch(/\bapi:(read|stage|public)\b/);
    expect(text).not.toContain('/proposals/{');
    expect(text).not.toContain(String.fromCharCode(0x2014));
  });

  it('gives every problem type a stable anchor', () => {
    const { container } = renderAt();
    expect(PROBLEM_TYPES.map((p) => p.type).sort()).toEqual([...BUILT_PROBLEM_TYPES].sort());
    for (const type of BUILT_PROBLEM_TYPES) {
      const row = container.querySelector(`[id="${type}"]`);
      expect(row, type).not.toBeNull();
      expect(row?.closest('section')?.id).toBe('errors');
    }
  });

  it('opens /developers/errors on the errors section', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderAt('/developers/errors');
    expect(scroll).toHaveBeenCalled();
    const target = scroll.mock.contexts[0] as Element;
    expect(target.id).toBe('errors');
  });

  it('scrolls to the problem type a type URL names', () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderAt('/developers/errors#rate-limited');
    const target = scroll.mock.contexts[0] as Element;
    expect(target.id).toBe('rate-limited');
  });

  it('filters the reference with the search box', () => {
    const { container } = renderAt();
    const search = screen.getByRole('searchbox', { name: 'Search the reference' });
    fireEvent.change(search, { target: { value: 'volunteer' } });
    const reference = container.querySelector('section#reference') as HTMLElement;
    expect(reference.querySelector('#op-discover_volunteer_opportunities')).not.toBeNull();
    expect(reference.querySelector('#op-list_grant_applications')).toBeNull();
    expect(within(reference).getByRole('status')).toHaveTextContent('1 route matches');

    fireEvent.change(search, { target: { value: 'zzzz no such route' } });
    expect(within(reference).getByRole('status')).toHaveTextContent('No routes match');
  });

  it('collapses the nav behind a toggle on a narrow screen', () => {
    renderAt();
    const toggle = screen.getByRole('button', { name: 'Contents' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Rate limits' })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Rate limits' })).toHaveAttribute(
      'href',
      '#rate-limits',
    );
  });

  it('copies a code block exactly', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { container } = renderAt();
    const quickstart = container.querySelector('section#quickstart') as HTMLElement;
    const [firstCopy] = within(quickstart).getAllByRole('button', { name: /copy/i });
    fireEvent.click(firstCopy);
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith('export MINDLIGHT_API_KEY="mlk_phil_..."'),
    );
    await waitFor(() => expect(firstCopy).toHaveTextContent('Copied'));
  });

  it('links to the platform status page', () => {
    renderAt();
    expect(screen.getByRole('link', { name: 'API status' })).toHaveAttribute(
      'href',
      'https://mindlight.studio/status',
    );
  });
});
