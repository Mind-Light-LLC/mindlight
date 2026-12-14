/**
 * Shared test mocks for FinancialCommandCenter component tests.
 *
 * Usage in test files:
 *   import '../__testutils__/mocks';
 *
 * This sets up framer-motion and lucide-react mocks before any component imports.
 */
import { vi } from 'vitest';
import React from 'react';

// ── lucide-react: explicit named exports for all icons used across FC tabs ──
const IconStub = (name) => (props) => React.createElement('span', { 'data-icon': name, ...props });

vi.mock('lucide-react', async () => {
  const actual = await vi.importActual<typeof import('lucide-react')>('lucide-react');

  return {
    ...actual,
    // OverviewTab icons
    DollarSign: IconStub('DollarSign'),
    TrendingUp: IconStub('TrendingUp'),
    TrendingDown: IconStub('TrendingDown'),
    Wallet: IconStub('Wallet'),
    PiggyBank: IconStub('PiggyBank'),
    ArrowUpRight: IconStub('ArrowUpRight'),
    ArrowDownRight: IconStub('ArrowDownRight'),
    Activity: IconStub('Activity'),
    Calendar: IconStub('Calendar'),
    Link2: IconStub('Link2'),
    // CashLiquidityTab icons
    Clock: IconStub('Clock'),
    RefreshCw: IconStub('RefreshCw'),
    AlertCircle: IconStub('AlertCircle'),
    ChevronRight: IconStub('ChevronRight'),
    // FundAccountingTab icons
    Shield: IconStub('Shield'),
    ShieldAlert: IconStub('ShieldAlert'),
    Plus: IconStub('Plus'),
    Trash2: IconStub('Trash2'),
    FolderOpen: IconStub('FolderOpen'),
    Loader2: IconStub('Loader2'),
    // ReportingTab icons
    BarChart3: IconStub('BarChart3'),
    FileText: IconStub('FileText'),
    BookOpen: IconStub('BookOpen'),
    Calculator: IconStub('Calculator'),
    Download: IconStub('Download'),
    CheckCircle2: IconStub('CheckCircle2'),
    // Common / fallback
    ChevronDown: IconStub('ChevronDown'),
    ChevronUp: IconStub('ChevronUp'),
    X: IconStub('X'),
    Check: IconStub('Check'),
    Info: IconStub('Info'),
    MoreHorizontal: IconStub('MoreHorizontal'),
    ExternalLink: IconStub('ExternalLink'),
    Eye: IconStub('Eye'),
    Mail: IconStub('Mail'),
  };
});

// ── framer-motion: forward all props to real DOM elements ──────────────────
vi.mock('framer-motion', () => {
  const motion = new Proxy(
    {},
    {
      get: (_, tag) => {
        if (typeof tag !== 'string') return undefined;
        return React.forwardRef((props, ref) => {
          // Strip framer-motion-specific props to avoid DOM warnings
          const FRAMER_PROPS = [
            'whileHover',
            'whileTap',
            'animate',
            'exit',
            'initial',
            'variants',
            'transition',
            'layout',
            'layoutId',
          ];
          const filtered = Object.fromEntries(
            Object.entries(props).filter(([key]) => !FRAMER_PROPS.includes(key)),
          );
          return React.createElement(tag, { ...filtered, ref });
        });
      },
    },
  );
  return {
    motion,
    AnimatePresence: ({ children }) => React.createElement(React.Fragment, null, children),
    useInView: () => [null, true],
    useAnimation: () => ({ start: vi.fn(), stop: vi.fn() }),
  };
});
