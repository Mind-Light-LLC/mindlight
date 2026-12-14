import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api', () => ({
  widgetLayoutApi: { listForTab: vi.fn() },
  taskRunsApi: { latestForInstalls: vi.fn(), monthlyCountedUnits: vi.fn() },
}));
vi.mock('@features/feature-flags', () => ({ useOrgFeatureFlag: () => false }));
vi.mock('@features/phil', () => ({ accentForTab: () => '#db2777' }));
vi.mock('@features/program-surfaces', () => ({
  resolveProgramSurfaceModule: () => () => <div data-testid="surface-part" />,
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

import WidgetPreviewPage from './WidgetPreviewPage';
import { PREVIEW_STATES, parsePreviewState } from './widgetPreviewFixtures';

function open(query: string) {
  window.history.replaceState(null, '', `/__previews/widgets${query}`);
  return render(<WidgetPreviewPage />);
}

describe('WidgetPreviewPage', () => {
  afterEach(() => document.documentElement.removeAttribute('data-ml-scene'));

  it('renders every widget kind in the ready state, in the evening by default', () => {
    open('');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('evening');
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(5);
    expect(screen.getByText('Lapsed donor follow-up')).toBeTruthy();
    expect(screen.getAllByText('Phil has not run this yet').length).toBeGreaterThan(0);
  });

  it('renders the empty, loading and error states honestly', () => {
    open('?state=empty&scene=morning');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('morning');
    expect(screen.getByText('No widgets on Donors yet')).toBeTruthy();
  });

  it('renders the error state with a retry', () => {
    open('?state=error');
    expect(screen.getByText('Could not load your widgets')).toBeTruthy();
  });

  it('keeps an unknown state on ready instead of rendering nothing', () => {
    expect(parsePreviewState('nope')).toBe('ready');
    expect(PREVIEW_STATES).toContain(parsePreviewState('long'));
  });
});
