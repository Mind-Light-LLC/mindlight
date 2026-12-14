/**
 * Real-React Canonical Mockup Studio Surface (`D-2026-10-06a` gated on
 * `mind-light-test-nonprofit` at `/dashboard?mockup=1` and dev `/__previews/mockup`).
 * Renders `mindlight-mockup` JSON specs directly through the production
 * `WorkspaceCardPage`, `CardFrame`, `StencilFace`, and `CanonicalCardPopup` components
 * so agent mockups and production UI are 100% identical by construction.
 */
import React, { Suspense, useCallback, useMemo, useState } from 'react';
import { Code2 } from 'lucide-react';
import { useToast } from '@components/ui/Toast';
import { Modal } from '@components/ui/Modal';
import { SurfaceState } from '@components/ui/SurfaceState';
import { line, typography } from '@styles/tokens';
import { pageAccent } from '../grid/CardFrame';
import { createLocalCardLayoutStore } from '../grid/cardLayoutStore';
import type { CardModule } from '../grid/cardModule';
import type { CardPage } from '../grid/gridTypes';
import v8Chrome from '../grid/v8Chrome.module.css';
import { WorkspaceCardPage } from '../grid/WorkspaceCardPage';
import gridStyles from '../stakeholderGrid/stakeholderGrid.module.css';
import inspStyles from '../stakeholderGrid/stakeholderInspector.module.css';
import {
  buildRegistryForMockupPage,
  parseExternalMockupJson,
  type RealReactMockupSpec,
} from './canonicalMockupSpecAdapter';
import { DEFAULT_CANONICAL_MOCKUP_SPEC } from './defaultCanonicalMockupSpec';

function createMemoryStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
  } as unknown as Storage;
}

const STENCIL_JUMPS: readonly {
  readonly label: string;
  readonly page: CardPage;
  readonly cardKey: string;
}[] = [
  { label: '01 Ledger', page: 'programs', cardKey: 'directory' },
  { label: '02 Pipeline', page: 'grants', cardKey: 'awards' },
  { label: '03 Schedule', page: 'programs', cardKey: 'funding' },
  { label: '04 Compliance', page: 'verification', cardKey: 'obligations' },
  { label: '05 Dossier', page: 'programs', cardKey: 'dossier' },
  { label: '06 Guided Flow', page: 'donors', cardKey: 'intake' },
  { label: '07 Audit Stream', page: 'verification', cardKey: 'trail' },
];

export interface CanonicalMockupStudioSurfaceProps {
  readonly initialSpec?: RealReactMockupSpec;
  readonly initialOpenCard?: string | null;
}

export function CanonicalMockupStudioSurface({
  initialSpec = DEFAULT_CANONICAL_MOCKUP_SPEC,
  initialOpenCard,
}: CanonicalMockupStudioSurfaceProps = {}): React.ReactElement {
  const toast = useToast();
  const [spec, setSpec] = useState<RealReactMockupSpec>(initialSpec);
  const [activePage, setActivePage] = useState<CardPage>(initialSpec.defaultPage);
  const [openCard, setOpenCard] = useState<string | null>(
    initialOpenCard !== undefined ? initialOpenCard : initialSpec.defaultCardKey,
  );
  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [jsonDraft, setJsonDraft] = useState('');

  const store = useMemo(() => createLocalCardLayoutStore(createMemoryStorage), []);

  const currentPageSpec = useMemo(
    () => spec.pages.find((p) => p.page === activePage) ?? spec.pages[0],
    [activePage, spec.pages],
  );

  const handleHopCard = useCallback((targetPage: CardPage, targetCardKey: string) => {
    setActivePage(targetPage);
    setOpenCard(targetCardKey);
  }, []);

  const built = useMemo(
    () => buildRegistryForMockupPage(currentPageSpec, handleHopCard),
    [currentPageSpec, handleHopCard],
  );

  const resolveConnectedLinks = useCallback(
    (mod: CardModule) => built.linksByCard.get(mod.card.key) ?? [],
    [built.linksByCard],
  );

  const handleWorkspaceTabNavigate = useCallback(
    (_dashboardTab: string, targetPage: CardPage, targetCardKey: string) => {
      setActivePage(targetPage);
      setOpenCard(targetCardKey);
    },
    [],
  );

  const handleApplyJson = (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const next = parseExternalMockupJson(jsonDraft);
      setSpec(next);
      setActivePage(next.defaultPage);
      setOpenCard(next.defaultCardKey);
      setJsonModalOpen(false);
      toast.success(`Loaded "${next.title}" into production React components.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid mockup JSON.';
      toast.error(msg);
    }
  };

  return (
    <div data-testid="canonical-mockup-studio-surface">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          padding: '0.6rem 1.25rem',
          borderBottom: `1px solid ${line.base}`,
          fontFamily: typography.family,
        }}
      >
        <div
          role="tablist"
          aria-label="Mockup Studio workspaces"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}
        >
          {spec.pages.map((p) => (
            <button
              key={p.page}
              type="button"
              role="tab"
              className={gridStyles.roomPill}
              aria-selected={p.page === currentPageSpec.page}
              data-testid={`studio-page-${p.page}`}
              onClick={() => {
                setActivePage(p.page);
                setOpenCard(null);
              }}
            >
              <span
                className={inspStyles.disciplineDot}
                style={{ background: pageAccent(p.page) }}
                aria-hidden="true"
              />
              <span>{p.title}</span>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          {spec === DEFAULT_CANONICAL_MOCKUP_SPEC
            ? STENCIL_JUMPS.map((jump) => (
                <button
                  key={jump.label}
                  type="button"
                  data-testid={`studio-stencil-${jump.cardKey}`}
                  className={`${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm}`}
                  onClick={() => {
                    setActivePage(jump.page);
                    setOpenCard(jump.cardKey);
                  }}
                >
                  {jump.label}
                </button>
              ))
            : null}
          <button
            type="button"
            data-testid="studio-load-json-btn"
            className={`${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm}`}
            onClick={() => setJsonModalOpen(true)}
          >
            <Code2 size={13} aria-hidden="true" />
            <span>Load Mockup JSON</span>
          </button>
        </div>
      </div>

      <Suspense
        fallback={
          <SurfaceState state="loading" shape="rows" lines={3} label="Loading Mockup Studio" />
        }
      >
        <WorkspaceCardPage
          key={`${spec.title}:${currentPageSpec.page}`}
          registry={built.registry}
          defaults={built.seeds}
          store={store}
          orgKey="mind-light-test-nonprofit"
          viewer={{ tier: 0, role: 'owner' }}
          label={`${currentPageSpec.title} cards`}
          title={currentPageSpec.title}
          subtitle={currentPageSpec.subtitle}
          freshnessLabel={currentPageSpec.freshness}
          brief={<span>{currentPageSpec.brief}</span>}
          openCard={openCard}
          onOpenCardChange={setOpenCard}
          resolveConnectedLinks={resolveConnectedLinks}
          canonicalWorkbench
          onNavigateWorkspaceTab={handleWorkspaceTabNavigate}
        />
      </Suspense>

      <Modal isOpen={jsonModalOpen} onClose={() => setJsonModalOpen(false)} size="lg">
        <Modal.Header
          title="Load mindlight-mockup JSON Spec"
          subtitle="Paste any JSON spec from the mindlight-mockup skill to render it through production React components."
          onClose={() => setJsonModalOpen(false)}
        />
        <Modal.Body>
          <form id="load-mockup-json-form" onSubmit={handleApplyJson}>
            <label className={inspStyles.relayFieldLabel}>
              <span>Mockup Spec JSON</span>
              <textarea
                rows={10}
                className={inspStyles.relayTextarea}
                value={jsonDraft}
                onChange={(e) => setJsonDraft(e.target.value)}
                placeholder='{"title": "New Feature Mockup", "popups": { ... }}'
              />
            </label>
          </form>
        </Modal.Body>
        <Modal.Footer align="end">
          <button
            type="button"
            className={`${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm}`}
            onClick={() => setJsonModalOpen(false)}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="load-mockup-json-form"
            className={`${v8Chrome.v8Btn} ${v8Chrome.v8BtnSm} ${v8Chrome.v8BtnPri}`}
          >
            Render in Production UI
          </button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

export default CanonicalMockupStudioSurface;
