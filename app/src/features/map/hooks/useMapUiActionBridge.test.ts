import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { dispatchMapUiAction } from '../utils/mapUiActionBus';
import { useMapUiActionBridge } from './useMapUiActionBridge';
import type { DiscoveryMapModel } from './useDiscoveryMapModel';

const makeModel = () => ({
  flyToPlace: vi.fn(async () => null),
  flyToCoords: vi.fn(),
  applyPrompt: vi.fn(),
  setDiscoveryMode: vi.fn(),
  setSelectedId: vi.fn(),
  resetFilters: vi.fn(),
});

const mount = (model: ReturnType<typeof makeModel>) =>
  renderHook(() => useMapUiActionBridge(model as unknown as DiscoveryMapModel));

describe('useMapUiActionBridge', () => {
  it('applies each bus action to the model', () => {
    const model = makeModel();
    mount(model);

    dispatchMapUiAction({ type: 'fly_to_place', place: 'Los Angeles' });
    expect(model.flyToPlace).toHaveBeenCalledWith('Los Angeles');

    dispatchMapUiAction({ type: 'fly_to_coords', center: [-118, 34], zoom: 9 });
    expect(model.flyToCoords).toHaveBeenCalledWith([-118, 34], 9);

    dispatchMapUiAction({ type: 'search', query: 'shelter' });
    expect(model.applyPrompt).toHaveBeenCalledWith('shelter');

    dispatchMapUiAction({ type: 'set_mode', mode: 'events' });
    expect(model.setDiscoveryMode).toHaveBeenCalledWith('events');

    dispatchMapUiAction({ type: 'select_org', id: 'org-1' });
    expect(model.setSelectedId).toHaveBeenCalledWith('org-1');

    dispatchMapUiAction({ type: 'reset' });
    expect(model.resetFilters).toHaveBeenCalledTimes(1);
  });

  it('defaults the zoom for fly_to_coords when omitted', () => {
    const model = makeModel();
    mount(model);
    dispatchMapUiAction({ type: 'fly_to_coords', center: [-118, 34] });
    expect(model.flyToCoords).toHaveBeenCalledWith([-118, 34], expect.any(Number));
  });

  it('unsubscribes on unmount', () => {
    const model = makeModel();
    const { unmount } = mount(model);
    unmount();
    dispatchMapUiAction({ type: 'reset' });
    expect(model.resetFilters).not.toHaveBeenCalled();
  });
});
