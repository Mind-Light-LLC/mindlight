import { describe, expect, it, vi } from 'vitest';
import { bindV8ScrollerCardMenu, resolveV8OverlayNonprofit } from './V8StakeholderOverlays';

describe('V8StakeholderOverlays', () => {
  it('resolves overlay nonprofit identity for stakeholder principals even when sceneNp is null', () => {
    const resolved = resolveV8OverlayNonprofit({
      isStakeholderPrincipal: true,
      canMountSceneOverlays: true,
      workspaceScopeId: 'prin-corp-1',
      activePrincipal: {
        id: 'prin-corp-1',
        principalKind: 'corporate',
        displayName: 'Acme Cloud',
        slug: 'acme',
        linkedNonprofitId: null,
        ein: null,
        domain: null,
        metadata: {},
        createdBy: 'u-1',
        createdAt: '',
        updatedAt: '',
      },
      sceneNp: null,
    });
    expect(resolved).toEqual({ id: 'prin-corp-1', name: 'Acme Cloud' });

    const menuSpy = vi.fn();
    const handlers = bindV8ScrollerCardMenu(true, menuSpy);
    handlers.onContextMenu({} as unknown as Parameters<typeof handlers.onContextMenu>[0]);
    expect(menuSpy).not.toHaveBeenCalled();
  });
});
