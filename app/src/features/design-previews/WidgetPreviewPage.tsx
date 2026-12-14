import { useEffect } from 'react';
import { WidgetGrid } from '@features/widgets';
import { workspaceAccent } from '@styles/palette';
import { typography } from '@styles/tokens';
import {
  PREVIEW_NOW,
  parsePreviewState,
  previewAllowance,
  previewGridState,
} from './widgetPreviewFixtures';

type Scene = 'evening' | 'morning';

/**
 * Dev-only template previews of the widget grid (UI standard v2, UI-WID-03):
 * `/__previews/widgets?state=ready|long|empty|loading|error&scene=evening|morning`.
 * The visual loop captures each state at three widths in both scenes and judges it by
 * the standard's rules, so a widget kind is approved once instead of per org. The
 * route exists only in a dev build (showcaseAndUtilityRoutes.tsx), and nothing here
 * reads or writes data.
 */
export default function WidgetPreviewPage() {
  const params = new URLSearchParams(window.location.search);
  const state = parsePreviewState(params.get('state'));
  const scene: Scene = params.get('scene') === 'morning' ? 'morning' : 'evening';

  // The theme contract's :root arm themes portals too, as DashboardFrame does.
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', scene);
    return () => {
      if (previous === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', previous);
    };
  }, [scene]);

  return (
    <div data-ml-scene={scene}>
      <main
        data-scene-native="true"
        data-testid="widget-preview"
        style={{
          minHeight: '100vh',
          padding: '2rem',
          background: 'var(--ml-color-bg-app)',
          color: 'var(--ml-color-text-primary)',
          fontFamily: typography.family,
        }}
      >
        <h1
          style={{
            margin: '0 0 1.5rem',
            fontFamily: typography.serif,
            fontSize: typography['4xl'],
            fontWeight: typography.semibold,
            color: 'var(--ml-color-text-primary)',
          }}
        >
          Donors
        </h1>
        {/* UI-STATE-03: every record below is a fixture, and the page says so. */}
        <p
          data-sample="true"
          style={{
            margin: '-1rem 0 1.5rem',
            fontSize: typography.sm,
            color: 'var(--ml-color-text-muted)',
          }}
        >
          Sample widgets: a template preview built from fixtures, not an organization&apos;s data.
        </p>
        <WidgetGrid
          workspaceLabel="Donors"
          accent={workspaceAccent.donors}
          nonprofitId="preview"
          state={previewGridState(state)}
          allowance={previewAllowance(state)}
          now={PREVIEW_NOW}
        />
      </main>
    </div>
  );
}
