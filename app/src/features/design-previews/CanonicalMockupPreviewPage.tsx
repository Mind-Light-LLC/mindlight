import { Suspense, useEffect } from 'react';
import { ToastProvider } from '@components/ui/Toast';
import { CanonicalMockupStudioSurface } from '@features/widgets';
import { typography } from '@styles/tokens';

type Scene = 'evening' | 'morning';

/**
 * Dev-only route `/__previews/mockup?scene=morning|evening` rendering `mindlight-mockup`
 * specs directly through production `WorkspaceCardPage` and `CanonicalCardPopup`.
 */
export default function CanonicalMockupPreviewPage() {
  const params = new URLSearchParams(window.location.search);
  const scene: Scene = params.get('scene') === 'evening' ? 'evening' : 'morning';

  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', scene);
    return () => {
      if (prev === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', prev);
    };
  }, [scene]);

  return (
    <ToastProvider>
      <div data-ml-scene={scene}>
        <main
          data-scene={scene}
          data-scene-native="true"
          data-testid="canonical-mockup-preview"
          style={{
            minHeight: '100vh',
            background: 'var(--ml-color-bg-app)',
            color: 'var(--ml-color-text-primary)',
            fontFamily: typography.family,
          }}
        >
          <Suspense fallback={<p>Loading canonical mockup preview.</p>}>
            <CanonicalMockupStudioSurface />
          </Suspense>
        </main>
      </div>
    </ToastProvider>
  );
}
