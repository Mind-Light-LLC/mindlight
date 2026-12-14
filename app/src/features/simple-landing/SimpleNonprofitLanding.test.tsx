import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SimpleNonprofitLanding from './SimpleNonprofitLanding';

const openCalendlyMock = vi.fn();

vi.mock('@contexts/CalendlyContext', () => ({
  useCalendly: () => ({
    openCalendly: openCalendlyMock,
    closeCalendly: vi.fn(),
    isOpen: false,
  }),
}));

let styleObserver: MutationObserver | null = null;

function sanitizeCssForJsdom(css: string): string {
  if (css.includes('_v8Dock_') || css.includes('_railAccount_')) return '';
  return css.replace(/[^{}]*:focus-visible[^{}]*\{[^}]*\}/g, '');
}

function stripFocusVisibleRules(): void {
  for (const el of document.head.querySelectorAll('style')) {
    const css = el.textContent ?? '';
    if (
      css.includes('_v8Dock_') ||
      css.includes('_railAccount_') ||
      css.includes(':focus-visible')
    ) {
      el.textContent = sanitizeCssForJsdom(css);
    }
  }
}

beforeEach(() => {
  openCalendlyMock.mockClear();
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }),
  );
  stripFocusVisibleRules();
  styleObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      const target = m.target instanceof Element ? m.target : m.target.parentElement;
      const css = target?.textContent ?? '';
      if (
        target?.tagName === 'STYLE' &&
        (css.includes('_v8Dock_') ||
          css.includes('_railAccount_') ||
          css.includes(':focus-visible'))
      ) {
        target.textContent = sanitizeCssForJsdom(css);
      } else {
        stripFocusVisibleRules();
      }
    }
  });
  styleObserver.observe(document.head, { childList: true, subtree: true, characterData: true });
});

afterEach(() => {
  styleObserver?.disconnect();
  styleObserver = null;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const renderLanding = () =>
  render(
    <MemoryRouter>
      <SimpleNonprofitLanding />
    </MemoryRouter>,
  );

describe('SimpleNonprofitLanding simplified homepage', () => {
  it('leads with the editorial AI agent hero and painterly gold workspace frame', () => {
    renderLanding();
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent(/The Frontier for\s*Public Benefit/i);
    expect(screen.getByTestId('hero-editorial-artwork')).toBeInTheDocument();
    expect(screen.getByTestId('hero-gold-workspace-frame')).toBeInTheDocument();
    expect(screen.getByTestId('hero-service-title')).toHaveTextContent('Donor Management.');
  });

  it('keeps em dashes and retired copy out of the entire homepage', () => {
    const { container } = renderLanding();
    const fullText = container.textContent ?? '';
    expect(fullText).not.toContain('\u2014');
    expect(fullText).not.toMatch(/Create Workspace/i);
    expect(fullText).not.toMatch(/Phil emphasized/i);
    expect(fullText).not.toMatch(/Document Upload|uploaded Drive documents/i);
    expect(fullText).not.toMatch(/small or mid-sized|sub-\$5M/i);
    expect(fullText).not.toMatch(/0% donation fee|0% platform fee|take donations at 0%/i);
    expect(screen.queryByTestId('landing-giving-map-cta')).toBeNull();
  });

  it('renders the simplified top navigation (Workspace, Security, Pricing), login link, and schedule meeting trigger', () => {
    renderLanding();
    const nav = screen.getByRole('navigation', { name: 'Main navigation' });
    for (const label of ['Network', 'Solutions', 'Use Cases', 'Security', 'Pricing']) {
      expect(nav).toHaveTextContent(label);
    }
    const login = screen.getByTestId('landing-workspace-cta');
    expect(login).toHaveTextContent('Log in');
    expect(login).toHaveAttribute('href', '/login');

    const scheduleButtons = screen.getAllByRole('button', { name: /Schedule a meeting/i });
    fireEvent.click(scheduleButtons[0]);
    expect(openCalendlyMock).toHaveBeenCalledTimes(1);
  });

  it('renders Security above Pricing below the hero stage', async () => {
    const { container } = renderLanding();
    await screen.findByRole('heading', {
      level: 2,
      name: /One flat plan for your whole organization\./i,
    });

    const security = container.querySelector('#sec-security');
    const pricing = container.querySelector('#sec-pricing');
    expect(security).not.toBeNull();
    expect(pricing).not.toBeNull();
    expect(
      security &&
        pricing &&
        Boolean(security.compareDocumentPosition(pricing) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    expect(container.querySelector('#sec-integrations')).toBeNull();
    expect(container.querySelector('#sec-model')).toBeNull();
  });

  it('syncs the pricing section when choosing Foundations, Corporate, or Beneficiaries in the hero', async () => {
    const { container } = renderLanding();
    await screen.findByRole('heading', {
      level: 2,
      name: /One flat plan for your whole organization\./i,
    });

    const hero = container.querySelector('#sec-hero') as HTMLElement;
    const pricing = container.querySelector('#sec-pricing');
    expect(pricing).toHaveAttribute('data-pricing-audience', 'nonprofit');

    fireEvent.click(within(hero).getByRole('button', { name: /Foundations/i }));
    expect(pricing).toHaveAttribute('data-pricing-audience', 'foundation');
    expect(screen.getByText('Mind Light Foundation')).toBeInTheDocument();
    expect(screen.getByText('$300')).toBeInTheDocument();

    fireEvent.click(within(hero).getByRole('button', { name: /Corporate/i }));
    expect(pricing).toHaveAttribute('data-pricing-audience', 'corporate');
    expect(screen.getByText('Corporate Impact')).toBeInTheDocument();
    expect(screen.getByText('$300')).toBeInTheDocument();

    fireEvent.click(within(hero).getByRole('button', { name: /Beneficiaries/i }));
    expect(pricing).toHaveAttribute('data-pricing-audience', 'community');
    expect(screen.getByText('Free Forever')).toBeInTheDocument();
    expect(container.textContent ?? '').not.toContain('\u2014');
    expect(container.textContent ?? '').not.toMatch(
      /0% donation fee|0% platform fee|take donations at 0%/i,
    );
  });

  it('opens the in-page Privacy, Terms, and Legal screen from the footer and returns to the homepage', async () => {
    renderLanding();
    expect(
      screen.getByText('© 2026 Mind Light, P.B.C. · mindlight.studio · US-FED & US-CA'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: 'Privacy' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Privacy Policy' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Terms' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Terms of Service' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Legal' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Legal, Disclaimers & Messaging' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Go back to homepage' })[0]);
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /The Frontier for\s*Public Benefit/i,
      }),
    ).toBeInTheDocument();
  });
});
