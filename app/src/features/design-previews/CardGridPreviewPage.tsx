import { Suspense, useEffect, useMemo, useState } from 'react';
import {
  WorkspaceCardPage,
  createLocalCardLayoutStore,
  getWorkspaceBlueprintById,
  renderBrief,
} from '@features/widgets';
import type { WorkspaceBlueprint } from '@features/widgets';
import { customWorkspacePageVars } from '@lib/workspaceVisualIdentity';
import { typography } from '@styles/tokens';
import { PREVIEW_DEFAULTS, PREVIEW_REGISTRY, buildPackPreview } from './cardGridPreviewFixtures';
import MemoryAndPhilPreviewPage from './MemoryAndPhilPreviewPage';

type Scene = 'evening' | 'morning';

/** Storage that lives as long as the page, so every open shows the default layout. */
function memoryStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  } as unknown as Storage;
}

export interface CardGridPreviewPageProps {
  /** Optional blueprint lookup override for unit tests; defaults to the bundled loader. */
  resolvePack?: (id: string) => WorkspaceBlueprint | null;
}

/**
 * Dev-only preview of the workspace card page (spec.md, "Acceptance for the program"):
 * `/__previews/card-grid?scene=evening|morning&arrange=1&card=<key>&pack=<id>`.
 * Without `pack`, renders the canonical Finances fixture grid. With `pack=<id>`,
 * renders that workspace blueprint's sample rows through the EvaluatedViewModel seam
 * with memory storage and zero database reads.
 */
export default function CardGridPreviewPage({
  resolvePack = getWorkspaceBlueprintById,
}: CardGridPreviewPageProps = {}) {
  const params = new URLSearchParams(window.location.search);
  const scene: Scene = params.get('scene') === 'morning' ? 'morning' : 'evening';
  const arranging = params.get('arrange') === '1' ? true : undefined;
  const packId = params.get('pack')?.trim() || null;
  const surface = params.get('surface')?.trim() || null;
  const [openCard, setOpenCard] = useState<string | null>(params.get('card'));
  const store = useMemo(() => createLocalCardLayoutStore(memoryStorage), []);

  const packBlueprint = useMemo(() => (packId ? resolvePack(packId) : null), [packId, resolvePack]);
  const packPreview = useMemo(
    () => (packBlueprint ? buildPackPreview(packBlueprint) : null),
    [packBlueprint],
  );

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

  if (surface === 'memory' || surface === 'phil') {
    return <MemoryAndPhilPreviewPage />;
  }

  if (packId) {
    return (
      <div data-ml-scene={scene}>
        <main
          data-scene-native="true"
          data-testid="card-grid-preview"
          data-pack-id={packId}
          style={{
            minHeight: '100vh',
            padding: '2rem',
            background: 'var(--ml-color-bg-app)',
            color: 'var(--ml-color-text-primary)',
            fontFamily: typography.family,
          }}
        >
          {packBlueprint && packPreview ? (
            <div
              data-testid="custom-workspace-surface"
              data-custom-ws-accent="true"
              data-color-id={packBlueprint.workspace.colorId}
              data-icon-id={packBlueprint.workspace.iconId}
              style={customWorkspacePageVars(packBlueprint.workspace.colorId, scene === 'evening')}
            >
              <Suspense fallback={<p>Loading the card page.</p>}>
                <WorkspaceCardPage
                  registry={packPreview.registry}
                  defaults={packPreview.plan.seeds}
                  store={store}
                  orgKey={`preview-pack:${packBlueprint.id}`}
                  viewer={{ tier: 0, role: 'owner' }}
                  label={`${packBlueprint.workspace.name} cards`}
                  title={packBlueprint.workspace.name}
                  subtitle={packPreview.plan.subtitle}
                  brief={renderBrief(packPreview.plan.briefSentence)}
                  openCard={openCard}
                  onOpenCardChange={setOpenCard}
                  arranging={arranging}
                />
              </Suspense>
            </div>
          ) : (
            <p data-testid="card-grid-preview-pack-missing">Unknown workspace pack: {packId}</p>
          )}
        </main>
      </div>
    );
  }

  return (
    <div data-ml-scene={scene}>
      <main
        data-scene-native="true"
        data-testid="card-grid-preview"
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
            margin: '0 0 0.5rem',
            fontFamily: typography.serif,
            fontSize: typography['4xl'],
            fontWeight: typography.semibold,
            color: 'var(--ml-color-text-primary)',
          }}
        >
          Finances
        </h1>
        {/* UI-STATE-03: every number below is a fixture, and the page says so. */}
        <p
          data-sample="true"
          style={{
            margin: '0 0 1.5rem',
            fontSize: typography.sm,
            color: 'var(--ml-color-text-muted)',
          }}
        >
          Sample cards: a template preview built from fixtures, not an organization&apos;s data.
          Nothing here is saved.
        </p>
        <Suspense fallback={<p>Loading the card page.</p>}>
          <WorkspaceCardPage
            registry={PREVIEW_REGISTRY}
            defaults={PREVIEW_DEFAULTS}
            store={store}
            orgKey="preview"
            viewer={{ tier: 0, role: 'owner' }}
            label="Finances cards"
            openCard={openCard}
            onOpenCardChange={setOpenCard}
            arranging={arranging}
          />
        </Suspense>
      </main>
    </div>
  );
}
