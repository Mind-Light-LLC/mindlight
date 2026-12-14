import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenSourceDocsPage } from './OpenSourceDocsPage';
import { MINDLIGHT_GITHUB_URL } from './docsPlaybookData';

const openCalendlyMock = vi.fn();

vi.mock('@contexts/CalendlyContext', () => ({
  useCalendly: () => ({
    openCalendly: openCalendlyMock,
    closeCalendly: vi.fn(),
    isOpen: false,
  }),
}));

beforeEach(() => {
  openCalendlyMock.mockClear();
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
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('OpenSourceDocsPage', () => {
  it('renders a simple 4-tab docs layout with GitHub link, internal use cases, AI modes, and API routes', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/docs']}>
        <OpenSourceDocsPage />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('open-source-docs-page')).toBeInTheDocument();

    const githubLink = screen.getByTestId('docs-open-source-github-link');
    expect(githubLink).toHaveAttribute('href', MINDLIGHT_GITHUB_URL);

    // Default tab: Get Started
    expect(screen.getByTestId('docs-active-panel')).toHaveTextContent('./start.sh');
    expect(screen.getByTestId('docs-active-panel')).toHaveTextContent('NonprofitSovereignStack');

    // Internal Use Cases tab
    fireEvent.click(screen.getByTestId('docs-tab-use-cases'));
    expect(screen.getByTestId('docs-active-panel')).toHaveTextContent(/QuickBooks/i);
    expect(screen.getByTestId('docs-active-panel')).toHaveTextContent(/PHIL_MODE=off/i);

    // Use Your Own AI tab
    fireEvent.click(screen.getByTestId('docs-tab-your-own-ai'));
    expect(screen.getByTestId('docs-active-panel')).toHaveTextContent(/claude mcp add/i);

    // API tab
    fireEvent.click(screen.getByTestId('docs-tab-api'));
    expect(screen.getByTestId('docs-full-api-link')).toHaveAttribute('href', '/developers');
    expect(screen.getByTestId('docs-active-panel')).toHaveTextContent('/api/v1/finance/board-pack');

    expect(container.textContent ?? '').not.toContain('\u2014');
  });
});
