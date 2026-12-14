import { afterEach, describe, expect, it, vi } from 'vitest';
import { dispatchMapUiAction, subscribeMapUiAction, type MapUiAction } from './mapUiActionBus';

describe('mapUiActionBus', () => {
  const unsubscribers: Array<() => void> = [];

  afterEach(() => {
    while (unsubscribers.length) unsubscribers.pop()?.();
  });

  it('delivers a dispatched action to a subscriber', () => {
    const handler = vi.fn();
    unsubscribers.push(subscribeMapUiAction(handler));

    const action: MapUiAction = { type: 'fly_to_place', place: 'Los Angeles' };
    dispatchMapUiAction(action);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(action);
  });

  it('stops delivery after unsubscribe', () => {
    const handler = vi.fn();
    const unsubscribe = subscribeMapUiAction(handler);
    unsubscribe();

    dispatchMapUiAction({ type: 'reset' });
    expect(handler).not.toHaveBeenCalled();
  });

  it('ignores malformed events on the channel', () => {
    const handler = vi.fn();
    unsubscribers.push(subscribeMapUiAction(handler));

    window.dispatchEvent(new CustomEvent('map-ui-action', { detail: { action: null } }));
    window.dispatchEvent(new CustomEvent('map-ui-action', { detail: {} }));
    window.dispatchEvent(new CustomEvent('map-ui-action', {}));

    expect(handler).not.toHaveBeenCalled();
  });

  it('supports each action variant', () => {
    const received: MapUiAction[] = [];
    unsubscribers.push(subscribeMapUiAction((a) => received.push(a)));

    dispatchMapUiAction({ type: 'fly_to_coords', center: [-118.24, 34.05], zoom: 10 });
    dispatchMapUiAction({ type: 'search', query: 'shelter' });
    dispatchMapUiAction({ type: 'set_mode', mode: 'events' });
    dispatchMapUiAction({ type: 'select_org', id: 'org-1' });

    expect(received.map((a) => a.type)).toEqual([
      'fly_to_coords',
      'search',
      'set_mode',
      'select_org',
    ]);
  });
});
