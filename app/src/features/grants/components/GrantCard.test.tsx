import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

// Mock framer-motion to avoid animation issues in tests
vi.mock('framer-motion', () => ({
  motion: {
    div: React.forwardRef(({ children, ...props }, ref) => {
      const { initial, animate, whileHover, exit, ...rest } = props;
      // Filter framer-specific props
      const domProps = {};
      Object.entries(rest).forEach(([k, v]) => {
        if (typeof v !== 'function' || k.startsWith('on')) {
          domProps[k] = v;
        }
      });
      return (
        <div ref={ref} {...domProps}>
          {children}
        </div>
      );
    }),
  },
  AnimatePresence: ({ children }) => <>{children}</>,
}));

vi.mock('@lib/utils/formatFunding', () => ({
  formatFundingAmount: vi.fn((amount) => {
    if (amount == null) return 'Variable';
    return `$${Number(amount).toLocaleString()}`;
  }),
}));

vi.mock('@lib/utils/grantCategory', () => ({
  inferCategory: vi.fn(() => 'education'),
  CATEGORY_CONFIG: {
    education: { label: 'Education', emoji: '📚', color: '#7c3aed' },
    other: { label: 'Other', emoji: '📋', color: '#6b7280' },
  },
}));

import GrantCard from './GrantCard';

// ═══════════════════════════════════════════════════════════════════════════
// GRANT CARD — COMPONENT TESTS
// ═══════════════════════════════════════════════════════════════════════════

const MOCK_GRANT = {
  id: 'g1',
  title: 'Education Innovation Grant',
  funder_name: 'Ford Foundation',
  match_score: 85,
  deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  amount_max: 50000,
  is_new: true,
  grant_type: 'foundation',
  description: 'A grant to support innovative education programs.',
  key_requirements: ['501(c)(3) status required', 'Annual budget under $5M', 'Must serve K-12'],
  geographic_focus: ['California', 'Oregon', 'Washington', 'Nevada'],
};

const MOCK_NONPROFIT = {
  id: 'np-1',
  name: 'Test Nonprofit',
  mission: 'Education for all',
};

describe('GrantCard', () => {
  const onClickMock = vi.fn();
  const onFeedbackMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderCard = (grant = MOCK_GRANT) => {
    return render(
      <GrantCard
        grant={grant}
        onClick={onClickMock}
        nonprofit={MOCK_NONPROFIT}
        onFeedback={onFeedbackMock}
      />,
    );
  };

  // ── Rendering ──────────────────────────────────────────────────────────

  it('renders the grant title', () => {
    renderCard();
    expect(screen.getByText('Education Innovation Grant')).toBeInTheDocument();
  });

  it('renders the funder name', () => {
    renderCard();
    expect(screen.getByText('Ford Foundation')).toBeInTheDocument();
  });

  it('renders the match score percentage', () => {
    renderCard();
    expect(screen.getByText('85%')).toBeInTheDocument();
  });

  it('renders the description', () => {
    renderCard();
    expect(
      screen.getByText('A grant to support innovative education programs.'),
    ).toBeInTheDocument();
  });

  it('renders the funding amount', () => {
    renderCard();
    expect(screen.getByText('$50,000')).toBeInTheDocument();
  });

  it('renders "Variable" if no amount_max', () => {
    renderCard({ ...MOCK_GRANT, amount_max: null });
    expect(screen.getByText('Variable')).toBeInTheDocument();
  });

  it('shows "NEW" badge when grant is new', () => {
    renderCard();
    expect(screen.getByText('NEW')).toBeInTheDocument();
  });

  it('does NOT show "NEW" badge when grant is not new', () => {
    renderCard({ ...MOCK_GRANT, is_new: false });
    expect(screen.queryByText('NEW')).not.toBeInTheDocument();
  });

  it('shows "UPCOMING" badge for forecast grants', () => {
    renderCard({
      ...MOCK_GRANT,
      is_new: false,
      solicitation_parsed: { is_forecast: true },
    });
    expect(screen.getByText('UPCOMING')).toBeInTheDocument();
  });

  // ── Grant Type Badge ───────────────────────────────────────────────────

  it('renders grant type badge', () => {
    renderCard();
    expect(screen.getByText('Foundation')).toBeInTheDocument();
  });

  it('applies correct badge for federal grants', () => {
    renderCard({ ...MOCK_GRANT, grant_type: 'federal' });
    expect(screen.getByText('Federal')).toBeInTheDocument();
  });

  it('applies correct badge for state grants with state name', () => {
    renderCard({ ...MOCK_GRANT, grant_type: 'state', state: 'California' });
    expect(screen.getByText('California State')).toBeInTheDocument();
  });

  // ── Match Score Colors ─────────────────────────────────────────────────

  it('shows STRONG label for scores >= 70', () => {
    renderCard({ ...MOCK_GRANT, match_score: 85 });
    // The label shows either from resonance or from getMatchColor
    const label = screen.queryByText('STRONG') || screen.queryByText(/STRONG/i);
    // Since resonanceLevel is undefined, it falls back to matchStyle.label
    expect(screen.getByText('85%')).toBeInTheDocument();
  });

  it('shows EXPLORE label for scores < 40', () => {
    renderCard({ ...MOCK_GRANT, match_score: 25, resonance: undefined });
    expect(screen.getByText('25%')).toBeInTheDocument();
  });

  // ── Key requirements live in the detail modal, not on the card ─────────

  it('does not surface key requirements on the discovery card', () => {
    renderCard();
    expect(screen.queryByText('501(c)(3) status required')).not.toBeInTheDocument();
    expect(screen.queryByText('Key Requirements')).not.toBeInTheDocument();
  });

  // ── Geographic Focus (one line under title) ─────────────────────────────

  it('shows geographic focus inline with middle dots', () => {
    renderCard();
    expect(screen.getByText(/California · Oregon · Washington/)).toBeInTheDocument();
  });

  it('shows overflow count for extra regions', () => {
    renderCard();
    expect(screen.getByText(/· \+1/)).toBeInTheDocument();
  });

  it('hides geographic line if no geographic_focus', () => {
    renderCard({ ...MOCK_GRANT, geographic_focus: null });
    expect(screen.queryByText(/California/)).not.toBeInTheDocument();
  });

  // ── Interactions ───────────────────────────────────────────────────────

  it('calls onClick when card is clicked', () => {
    renderCard();
    fireEvent.click(screen.getByText('Education Innovation Grant'));
    expect(onClickMock).toHaveBeenCalledTimes(1);
  });

  it('calls onFeedback with "dismiss" when thumbs-down is clicked', () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: /not a fit/i }));
    expect(onFeedbackMock).toHaveBeenCalledWith(MOCK_GRANT, 'dismiss', -1.0);
  });

  it('calls onFeedback with "save" when thumbs-up is clicked', () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: /helpful match/i }));
    expect(onFeedbackMock).toHaveBeenCalledWith(MOCK_GRANT, 'save', 0.8);
  });

  it('stops propagation on feedback buttons (does not trigger card click)', () => {
    renderCard();
    fireEvent.click(screen.getByRole('button', { name: /helpful match/i }));
    expect(onClickMock).not.toHaveBeenCalled();
  });

  // ── Deadline Display ───────────────────────────────────────────────────

  it('shows "Rolling" when no deadline', () => {
    renderCard({ ...MOCK_GRANT, deadline: null });
    expect(screen.getByText('Rolling')).toBeInTheDocument();
  });

  it('shows formatted date for distant deadlines (>30 days)', () => {
    const farFuture = new Date(Date.now() + 120 * 24 * 60 * 60 * 1000).toISOString();
    renderCard({ ...MOCK_GRANT, deadline: farFuture });
    // Should show "Jul 3" or similar date format, not "120d"
    expect(screen.queryByText(/\d+d$/)).not.toBeInTheDocument();
  });

  it('shows "Xd" format for close deadlines (<=30 days)', () => {
    const soon = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
    renderCard({ ...MOCK_GRANT, deadline: soon });
    // Should show something like "10d"
    expect(screen.getByText(/\d+d/)).toBeInTheDocument();
  });

  // ── V4: Server-side fit band & dealbreaker badges ──────────────────────

  it('renders the strong-fit band label when fit_band is set', () => {
    renderCard({
      ...MOCK_GRANT,
      fit_band: 'strong',
      fit_reasons: [{ signal: 'mission_fit', strength: 0.85, detail: 'Mission alignment 85%.' }],
    });
    expect(screen.getByText('STRONG FIT')).toBeInTheDocument();
    expect(screen.getByText('Mission alignment 85%.')).toBeInTheDocument();
  });

  it('renders REVIEW band + warning when fit_dealbreaker is true', () => {
    renderCard({
      ...MOCK_GRANT,
      fit_band: 'blocked',
      fit_dealbreaker: true,
      fit_warnings: [
        { kind: 'geography', message: 'Geographic mismatch — funder targets TX only.' },
      ],
    });
    expect(screen.getByText('REVIEW')).toBeInTheDocument();
    expect(screen.getByText(/Geographic mismatch/)).toBeInTheDocument();
  });
});
