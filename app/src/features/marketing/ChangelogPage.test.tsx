import React from 'react';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { renderWithProviders } from '@/test/fixtures';
import ChangelogPage from './ChangelogPage';
import { CHANGELOG_TITLE_WORD } from './changelog/ChangelogTitleTypewriter';

vi.mock('@components/ui/PageMeta', () => ({
  default: () => null,
}));

vi.mock('framer-motion', () => {
  const MotionDiv = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
    (
      {
        children,
        animate: _animate,
        initial: _initial,
        transition: _transition,
        whileInView: _whileInView,
        viewport: _viewport,
        ...rest
      }: React.HTMLAttributes<HTMLDivElement> & {
        animate?: unknown;
        initial?: unknown;
        transition?: unknown;
        whileInView?: unknown;
        viewport?: unknown;
      },
      ref,
    ) => (
      <div ref={ref} {...rest}>
        {children}
      </div>
    ),
  );
  MotionDiv.displayName = 'MotionDiv';

  return {
    motion: {
      div: MotionDiv,
      article: MotionDiv,
      aside: MotionDiv,
      header: MotionDiv,
    },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

describe('ChangelogPage', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
        onchange: null,
      })),
    });
  });

  it('renders title with typed CHANGELOG tag, version column, and release cards', () => {
    renderWithProviders(
      <MemoryRouter>
        <ChangelogPage />
      </MemoryRouter>,
    );

    const pageTitle = screen.getByRole('heading', { level: 1 });
    expect(pageTitle).toHaveTextContent(CHANGELOG_TITLE_WORD);
    expect(screen.getByRole('img', { name: /mind light/i })).toBeInTheDocument();

    const tagText = document.querySelector('.ml-changelog-title-tag .ml-changelog-typewriter-text');
    expect(tagText).toBeTruthy();
    expect(tagText).toHaveTextContent(CHANGELOG_TITLE_WORD);

    expect(screen.getByText('1.1.0')).toBeInTheDocument();

    expect(
      screen.getByRole('heading', { level: 3, name: /^Programs and Workspaces$/ }),
    ).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /product \(3\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /improvements \(2\)/i })).toBeInTheDocument();

    expect(
      screen.getByRole('link', { name: /send an email to hello@mindlight\.studio/i }),
    ).toHaveAttribute('href', expect.stringContaining('mailto:hello@mindlight.studio'));
  });
});
