/**
 * Dev-only real React UI preview route `/__previews/memory-and-phil`:
 * - `?tab=memory&scene=morning` (with optional `&card=files|confirm|who|yearly|...`)
 * - `?tab=phil&role=admin|member&scene=morning` (with optional `&card=connections|guardrails|activity|chats`)
 *
 * Uses production `WorkspaceCardPage`, `CardFrame`, `StencilFace`, and viewport-fitted
 * `CanonicalCardPopup` (`canonicalWorkbench={true}`) in Morning light mode only.
 */
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { ToastProvider } from '@components/ui/Toast';
import { workspaceAccentVars } from '@features/phil';
import {
  WorkspaceCardPage,
  v8Faces,
  type CardLayoutStore,
  type CardViewer,
} from '@features/widgets';
import { typography } from '@styles/tokens';
import titledStyles from './previewTitledPage.module.css';
import {
  MEMORY_PREVIEW_REGISTRY,
  MEMORY_PREVIEW_SEEDS,
  MemoryPreviewProvider,
  useMemoryPreview,
} from './fixtures/memoryActionCardFixtures';
import {
  PhilTabPreviewProvider,
  buildPhilPreviewRegistry,
  usePhilTabPreview,
  type PhilPreviewRole,
} from './fixtures/philActionCardFixtures';

const FIXED_PREVIEW_STORE: CardLayoutStore = {
  load: () => Promise.resolve([]),
  save: () => Promise.resolve(),
};

const NO_CUSTOM_VIEWS = (): void => undefined;

function MemorySurfaceBody({
  openCard,
  onOpenCardChange,
}: {
  readonly openCard: string | null;
  readonly onOpenCardChange: (next: string | null) => void;
}) {
  const { candidates } = useMemoryPreview();
  const viewer = useMemo<CardViewer>(() => ({ tier: 0, role: 'admin' }), []);

  return (
    <div
      className={titledStyles.titledGold}
      data-testid="memory-card-page"
      data-titled-gold-page="true"
      style={workspaceAccentVars('home', 'morning') as unknown as React.CSSProperties}
    >
      <WorkspaceCardPage
        registry={MEMORY_PREVIEW_REGISTRY}
        defaults={MEMORY_PREVIEW_SEEDS}
        store={FIXED_PREVIEW_STORE}
        orgKey="preview-org-memory"
        viewer={viewer}
        label="Memory cards"
        openCard={openCard}
        onOpenCardChange={onOpenCardChange}
        arranging={false}
        onBuildWithPhil={NO_CUSTOM_VIEWS}
        canonicalWorkbench={true}
        title="Memory"
        subtitle="What your organization knows, your stored files and connections, and when each fact was true."
        headerTools={
          <>
            <button
              type="button"
              className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
              data-testid="memory-upload-btn"
              onClick={() => onOpenCardChange('files')}
            >
              <Upload size={15} aria-hidden="true" /> Upload
            </button>
            <button type="button" className={v8Faces.v8Btn} data-testid="memory-download-btn">
              <Download size={15} aria-hidden="true" /> Download
            </button>
          </>
        }
        brief={
          <span data-testid="memory-preview-brief">
            {candidates.length > 0 ? (
              <>
                <b>{`${candidates.length} ${candidates.length === 1 ? 'fact waits' : 'facts wait'} to confirm.`}</b>{' '}
              </>
            ) : null}
            <b>8 of 9</b> parts of your record are filled in, with 9 files and 2 connected platforms
            synced.
          </span>
        }
      />
    </div>
  );
}

function PhilSurfaceBody({
  role,
  openCard,
  onOpenCardChange,
}: {
  readonly role: PhilPreviewRole;
  readonly openCard: string | null;
  readonly onOpenCardChange: (next: string | null) => void;
}) {
  const { chats, paused } = usePhilTabPreview();
  const operatingCount = chats.filter((c) => c.operating).length;
  const built = useMemo(() => buildPhilPreviewRegistry(role), [role]);
  const viewer = useMemo<CardViewer>(
    () => (role === 'admin' ? { tier: 0, role: 'admin' } : { tier: 2, role: 'staff' }),
    [role],
  );

  return (
    <div
      className={titledStyles.titledGold}
      data-testid="phil-card-page"
      data-titled-gold-page="true"
      data-phil-role={role}
      style={workspaceAccentVars('home', 'morning') as unknown as React.CSSProperties}
    >
      <WorkspaceCardPage
        registry={built.registry}
        defaults={built.seeds}
        store={FIXED_PREVIEW_STORE}
        orgKey={`preview-org-phil-${role}`}
        viewer={viewer}
        label="Phil cards"
        openCard={openCard}
        onOpenCardChange={onOpenCardChange}
        arranging={false}
        onBuildWithPhil={NO_CUSTOM_VIEWS}
        canonicalWorkbench={true}
        title="Phil"
        subtitle="Connections to platforms and agents, guardrails, activity, and your conversations."
        freshnessLabel={
          paused
            ? 'Paused by admin'
            : operatingCount > 0
              ? `Operating on ${operatingCount} ${operatingCount === 1 ? 'chat' : 'chats'}`
              : 'Idle'
        }
        brief={
          <span data-testid="phil-preview-brief">
            {operatingCount > 0 ? (
              <>
                <b>{`Phil is operating on ${operatingCount} ${operatingCount === 1 ? 'chat' : 'chats'} right now.`}</b>{' '}
              </>
            ) : (
              <b>Nothing waits on a decision. </b>
            )}
            {role === 'admin'
              ? 'Viewing full organization and shared admin activity.'
              : 'Viewing your own activity and shared admin updates.'}
          </span>
        }
      />
    </div>
  );
}

export default function MemoryAndPhilPreviewPage(): React.ReactElement {
  const params = new URLSearchParams(window.location.search);
  const selected = params.get('surface') ?? params.get('tab');
  const tab = selected === 'phil' ? 'phil' : 'memory';
  const role: PhilPreviewRole = params.get('role') === 'member' ? 'member' : 'admin';
  const initialCard = params.get('upload') === '1' ? 'files' : params.get('card')?.trim() || null;
  const [openCard, setOpenCard] = useState<string | null>(initialCard);

  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', 'morning');
    return () => {
      if (prev === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', prev);
    };
  }, []);

  return (
    <ToastProvider>
      <div data-ml-scene="morning">
        <main
          data-scene="morning"
          data-scene-native="true"
          data-testid="memory-and-phil-preview"
          style={{
            minHeight: '100vh',
            background: 'var(--ml-color-bg-app)',
            color: 'var(--ml-color-text-primary)',
            fontFamily: typography.family,
          }}
        >
          <Suspense fallback={<p>Loading workspace preview.</p>}>
            {tab === 'phil' ? (
              <PhilTabPreviewProvider role={role}>
                <PhilSurfaceBody role={role} openCard={openCard} onOpenCardChange={setOpenCard} />
              </PhilTabPreviewProvider>
            ) : (
              <MemoryPreviewProvider>
                <MemorySurfaceBody openCard={openCard} onOpenCardChange={setOpenCard} />
              </MemoryPreviewProvider>
            )}
          </Suspense>
        </main>
      </div>
    </ToastProvider>
  );
}
