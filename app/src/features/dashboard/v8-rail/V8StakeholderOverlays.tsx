import React, {
  Suspense,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import type { StakeholderPrincipal, StakeholderPrincipalKind } from '@api';
import TrialBanner from '../v2/TrialBanner';
import * as philMod from '@features/phil';
import { resolveStakeholderPillPlaceholder } from './v8StakeholderRailModel';

const LazyConfirmLogoutModal = React.lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- defer logout confirmation dialog out of eager shell chunk
    import('../v2/DashboardFrame/components/ConfirmLogoutModal'),
);
const LazyEmailVerificationBanner = React.lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- defer unverified email banner out of eager shell chunk
    import('../v2/DashboardFrame/components/EmailVerificationBanner'),
);
const LazySandboxBanner = React.lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- defer anonymous sandbox banner out of eager shell chunk
    import('../v2/DashboardFrame/components/SandboxBanner'),
);
const LazyUpgradeToVerifiedBanner = React.lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- defer pro verification upsell banner out of eager shell chunk
    import('../v2/DashboardFrame/components/UpgradeToVerifiedBanner'),
);
const LazyTrialExpiredModal = React.lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- defer trial-expired modal out of eager shell chunk
    import('../v2/TrialExpiredModal'),
);

const SUPPRESSED_PILL_BAR_TABS = new Set(['settings', 'team', 'phil']);
const CARD_EDIT_GUARD = 'input, textarea, select, [contenteditable="true"]';

export function resolveV8OverlayNonprofit(params: {
  isStakeholderPrincipal: boolean;
  canMountSceneOverlays: boolean;
  workspaceScopeId: string | null;
  activePrincipal: StakeholderPrincipal | null;
  sceneNp: { id: string; name: string | null } | null;
}): { id: string; name: string | null } | null {
  const {
    isStakeholderPrincipal,
    canMountSceneOverlays,
    workspaceScopeId,
    activePrincipal,
    sceneNp,
  } = params;
  if (isStakeholderPrincipal && canMountSceneOverlays && workspaceScopeId && activePrincipal) {
    return { id: workspaceScopeId, name: activePrincipal.displayName };
  }
  if (sceneNp) return sceneNp;
  if (canMountSceneOverlays && workspaceScopeId) {
    return { id: workspaceScopeId, name: activePrincipal?.displayName ?? null };
  }
  return null;
}

export function bindV8ScrollerCardMenu(
  memorySurfaceActive: boolean,
  openCardMenu: (cardEl: HTMLElement, x: number, y: number) => void,
) {
  return {
    onContextMenu: (event: MouseEvent<HTMLDivElement>) => {
      if (memorySurfaceActive) return;
      const target = event.target as HTMLElement | null;
      if (!target || target.closest(CARD_EDIT_GUARD)) return;
      const cardEl = target.closest<HTMLElement>('article[data-page]');
      if (!cardEl) return;
      event.preventDefault();
      openCardMenu(cardEl, event.clientX, event.clientY);
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      if (memorySurfaceActive) return;
      if (!(event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) return;
      const target = event.target as HTMLElement | null;
      if (!target || target.closest(CARD_EDIT_GUARD)) return;
      const cardEl = target.closest<HTMLElement>('article[data-page]');
      if (!cardEl) return;
      event.preventDefault();
      const rect = cardEl.getBoundingClientRect();
      openCardMenu(cardEl, rect.left + 24, rect.top + 32);
    },
  };
}

export interface V8StakeholderOverlaysProps {
  workspaceScopeId: string | null;
  principalName: string | null;
  principalKind: StakeholderPrincipalKind | null;
  isStakeholderPrincipal: boolean;
  activeTab: string;
  philOpen: boolean;
  onOpenPhil: () => void;
  memorySurfaceActive: boolean;
}

function StakeholderPhilPillSlot({
  principalKind,
  activeTab,
  philOpen,
  onOpenPhil,
}: {
  principalKind: StakeholderPrincipalKind | null;
  activeTab: string;
  philOpen: boolean;
  onOpenPhil: () => void;
}) {
  const rootTab = activeTab.split(':')[0] ?? 'home';
  const hasBridgeHook = 'useStakeholderPhilBridge' in philMod;
  const bridge = hasBridgeHook
    ? // eslint-disable-next-line react-hooks/rules-of-hooks -- static module export check for partial test mocks
      philMod.useStakeholderPhilBridge({ activeRoom: rootTab, nonprofitId: null })
    : null;

  const placeholder = resolveStakeholderPillPlaceholder(
    principalKind,
    activeTab,
    bridge?.placeholder ?? null,
  );

  const slotRef = useRef<HTMLDivElement>(null);
  const [hasExternalBar, setHasExternalBar] = useState(false);

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const sync = () => {
      const bars = Array.from(
        document.querySelectorAll<HTMLElement>('[data-testid="phil-island-bar"]'),
      );
      const external = bars.find((el) => !slotRef.current?.contains(el)) ?? null;
      setHasExternalBar(Boolean(external));
      if (external) {
        const field = external.querySelector<HTMLTextAreaElement>(
          '[data-testid="phil-island-field"]',
        );
        if (field && field.placeholder !== placeholder) {
          field.placeholder = placeholder;
        }
      }
    };
    sync();
    if (typeof MutationObserver === 'undefined') return undefined;
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [placeholder]);

  if (!('PhilPillBar' in philMod)) return null;
  const PillBarComponent = philMod.PhilPillBar;

  const handleSend = (text: string) => {
    if (bridge) {
      bridge.askPhilFromStakeholderSurface(text);
    } else if ('askPhilFromStakeholderSurface' in philMod) {
      philMod.askPhilFromStakeholderSurface(text);
    }
    onOpenPhil();
  };

  return (
    <div ref={slotRef} data-testid="stakeholder-phil-pill-slot">
      {!hasExternalBar ? (
        <PillBarComponent
          hidden={philOpen}
          footClaimed={rootTab === 'team-chat'}
          chip={null}
          reaction={null}
          placeholder={placeholder}
          voice={{ available: false, isArmed: false, toggle: () => {} }}
          onOpen={onOpenPhil}
          onSend={handleSend}
          onOrbReact={() => {}}
        />
      ) : null}
    </div>
  );
}

export function V8StakeholderOverlays({
  workspaceScopeId,
  principalName,
  principalKind,
  isStakeholderPrincipal,
  activeTab,
  philOpen,
  onOpenPhil,
  memorySurfaceActive,
}: V8StakeholderOverlaysProps) {
  const rootTab = activeTab.split(':')[0] ?? 'home';
  const showPillSlot =
    isStakeholderPrincipal && !memorySurfaceActive && !SUPPRESSED_PILL_BAR_TABS.has(rootTab);
  const ActionHost =
    'StakeholderPhilActionHost' in philMod ? philMod.StakeholderPhilActionHost : null;

  return (
    <>
      {workspaceScopeId && ActionHost ? (
        <ActionHost workspaceScopeId={workspaceScopeId} principalName={principalName} />
      ) : null}
      {showPillSlot ? (
        <StakeholderPhilPillSlot
          principalKind={principalKind}
          activeTab={activeTab}
          philOpen={philOpen}
          onOpenPhil={onOpenPhil}
        />
      ) : null}
    </>
  );
}

export function V8ShellTopBanners({
  showVerifyEmail,
  userEmail,
  showSandboxBanner,
  isSandboxHovered,
  onClaimClick,
  setIsSandboxHovered,
}: {
  showVerifyEmail: boolean;
  userEmail?: string | null;
  showSandboxBanner: boolean;
  isSandboxHovered: boolean;
  onClaimClick: () => void;
  setIsSandboxHovered: (hovered: boolean) => void;
}) {
  return (
    <>
      {showVerifyEmail ? (
        <Suspense fallback={null}>
          <LazyEmailVerificationBanner email={userEmail} />
        </Suspense>
      ) : null}
      <TrialBanner />
      {showSandboxBanner ? (
        <Suspense fallback={null}>
          <LazySandboxBanner
            isSandboxHovered={isSandboxHovered}
            onClaimClick={onClaimClick}
            setIsSandboxHovered={setIsSandboxHovered}
          />
        </Suspense>
      ) : null}
    </>
  );
}

export function V8ShellFooterModals({
  showUpgradeBanner,
  nonprofitId,
  isTrialExpired,
  confirmLogoutOpen,
  onCloseLogout,
  onConfirmLogout,
  unsavedItems,
}: {
  showUpgradeBanner: boolean;
  nonprofitId?: string;
  isTrialExpired: boolean;
  confirmLogoutOpen: boolean;
  onCloseLogout: () => void;
  onConfirmLogout: () => void;
  unsavedItems: string[];
}) {
  return (
    <>
      {showUpgradeBanner ? (
        <Suspense fallback={null}>
          <LazyUpgradeToVerifiedBanner nonprofitId={nonprofitId} />
        </Suspense>
      ) : null}
      {isTrialExpired ? (
        <Suspense fallback={null}>
          <LazyTrialExpiredModal isOpen={true} onClose={() => {}} />
        </Suspense>
      ) : null}
      {confirmLogoutOpen ? (
        <Suspense fallback={null}>
          <LazyConfirmLogoutModal
            isOpen={true}
            onClose={onCloseLogout}
            onConfirm={onConfirmLogout}
            unsavedItems={unsavedItems}
          />
        </Suspense>
      ) : null}
    </>
  );
}
