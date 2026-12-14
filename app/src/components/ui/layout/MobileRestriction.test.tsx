import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import {
  INERT_STAKEHOLDER_PRINCIPAL,
  StakeholderPrincipalOverrideProvider,
} from '@contexts/StakeholderPrincipalContext';
import MobileRestriction from './MobileRestriction';
import en from '../../../i18n/resources/en/common.json';
import es from '../../../i18n/resources/es/common.json';
import ar from '../../../i18n/resources/ar/common.json';

// The component reads its copy through react-i18next; resolve keys against the
// English bundle here so the test pins the words, not the key names.
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) =>
      key
        .split('.')
        .reduce<unknown>((node, part) => (node as Record<string, unknown>)?.[part], en) ?? key,
  }),
}));

/**
 * The gate stays (decided 2026-09-02) and its copy is the product's voice:
 * plain, warm, and honest about why. These pin the words that were rewritten
 * and the words that must never come back.
 */
describe('MobileRestriction copy', () => {
  it('renders the rewritten copy through i18n keys', () => {
    render(<MobileRestriction />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(en.desktop.requiredTitle);
    expect(screen.getByText(en.desktop.requiredBody)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Watch our films/ })).toHaveAttribute(
      'href',
      'https://www.youtube.com/@mindlightfilms',
    );
    expect(screen.getByRole('button', { name: 'Email us' })).toBeInTheDocument();
    expect(screen.queryByText('DEV_BYPASS')).not.toBeInTheDocument();
  });

  it('carries no ecosystem or telemetry language in any locale', () => {
    const banned = /ecosystem|telemetry|institutional|ecosistema|telemetr|منظومة|القياس/i;
    for (const locale of [en, es, ar]) {
      for (const value of Object.values(locale.desktop)) {
        expect(value).not.toMatch(banned);
      }
    }
  });

  it('has no version tag', () => {
    render(<MobileRestriction />);
    expect(screen.queryByText(/ML-ECOSYSTEM/)).not.toBeInTheDocument();
  });

  it('returns null for donor, board, and beneficiary hats (mobile-exempt)', () => {
    for (const principalKind of ['donor', 'board', 'beneficiary'] as const) {
      const { container, unmount } = render(
        <StakeholderPrincipalOverrideProvider
          value={{ ...INERT_STAKEHOLDER_PRINCIPAL, principalKind }}
        >
          <MobileRestriction />
        </StakeholderPrincipalOverrideProvider>,
      );
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });

  it('still renders for nonprofit, foundation, and corporate hats', () => {
    for (const principalKind of ['nonprofit', 'foundation', 'corporate'] as const) {
      const { unmount } = render(
        <StakeholderPrincipalOverrideProvider
          value={{ ...INERT_STAKEHOLDER_PRINCIPAL, principalKind }}
        >
          <MobileRestriction />
        </StakeholderPrincipalOverrideProvider>,
      );
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(en.desktop.requiredTitle);
      unmount();
    }
  });
});
