import { act, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as identity from '@lib/workspaceVisualIdentity';
import type { RailCustomWorkspace } from '../railToolkitLayout';

const flags = vi.hoisted(() => ({ preview: true }));
vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string) => key === 'phil.workspace_preview' && flags.preview,
}));

import {
  GhostRailEntry,
  OPEN_PAGE_WAIT_MS,
  parseOpenPageRequest,
  parsePreviewSignal,
  useRailWorkspacePreview,
  type RailWorkspacePreviewOptions,
} from './GhostRailEntry';
import v8Styles from './v8Rail.module.css';

const fire = (name: string, detail: Record<string, unknown>) =>
  act(() => {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  });
const openPreview = (cardId = 'card-1', name = 'Food Pantry') =>
  fire('mindlight:workspace-preview', { open: true, cardId, name, colorId: 'programs' });

const volunteers: RailCustomWorkspace = {
  id: 'custom:programs:volunteers',
  label: 'Volunteers',
  baseWorkspace: 'programs',
  pageId: 'page-9',
  group: 'primary',
};

function setup(customList: RailCustomWorkspace[] = []) {
  const onOpenCustom = vi.fn();
  const setActiveTab = vi.fn();
  const hook = renderHook((props: RailWorkspacePreviewOptions) => useRailWorkspacePreview(props), {
    initialProps: { orgId: 'np-1', customList, onOpenCustom, setActiveTab },
  });
  return { ...hook, onOpenCustom, setActiveTab };
}

beforeEach(() => {
  flags.preview = true;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('parsePreviewSignal', () => {
  it('reads an open preview with its name and accent', () => {
    expect(
      parsePreviewSignal({ open: true, cardId: ' c1 ', name: ' Volunteers ', colorId: 'events' }),
    ).toEqual({ cardId: 'c1', ghost: { cardId: 'c1', name: 'Volunteers', colorId: 'events' } });
    expect(parsePreviewSignal({ open: true, cardId: 'c1', name: 'V' })).toEqual({
      cardId: 'c1',
      ghost: { cardId: 'c1', name: 'V', colorId: null },
    });
  });

  it('reads a close and rejects anything without a card id or a name', () => {
    expect(parsePreviewSignal({ open: false, cardId: 'c1' })).toEqual({
      cardId: 'c1',
      ghost: null,
    });
    expect(parsePreviewSignal({ cardId: 'c1' })).toEqual({ cardId: 'c1', ghost: null });
    expect(parsePreviewSignal({ open: true, cardId: 'c1', name: '  ' })).toBeNull();
    expect(parsePreviewSignal({ open: true, name: 'V' })).toBeNull();
    expect(parsePreviewSignal(null)).toBeNull();
    expect(parsePreviewSignal(['c1'])).toBeNull();
  });
});

describe('parseOpenPageRequest', () => {
  it('needs a page id and defaults the tab to programs', () => {
    expect(parseOpenPageRequest({ pageId: 'p1', title: 'Food Pantry' })).toEqual({
      pageId: 'p1',
      title: 'Food Pantry',
      tab: 'programs',
    });
    expect(parseOpenPageRequest({ pageId: 'p1', tab: 'events' })).toMatchObject({ tab: 'events' });
    expect(parseOpenPageRequest({ title: 'x' })).toBeNull();
    expect(parseOpenPageRequest('p1')).toBeNull();
  });
});

describe('useRailWorkspacePreview', () => {
  it('holds the latest open preview and clears only on its own close', () => {
    const { result } = setup();
    expect(result.current).toBeNull();
    openPreview('card-1', 'Food Pantry');
    expect(result.current).toEqual({ cardId: 'card-1', name: 'Food Pantry', colorId: 'programs' });
    openPreview('card-1', 'Pantry');
    expect(result.current?.name).toBe('Pantry');
    fire('mindlight:workspace-preview', { open: false, cardId: 'card-2' });
    expect(result.current?.cardId).toBe('card-1');
    fire('mindlight:workspace-preview', { open: false, cardId: 'card-1' });
    expect(result.current).toBeNull();
  });

  it('never persists: a remount starts with no ghost', () => {
    const first = setup();
    openPreview();
    expect(first.result.current).not.toBeNull();
    first.unmount();
    expect(setup().result.current).toBeNull();
  });

  it('opens a listed page by pageId through the rail click path', () => {
    const { result, onOpenCustom, setActiveTab } = setup([volunteers]);
    openPreview();
    fire('mindlight:open-workspace-page', {
      pageId: 'page-9',
      title: 'Volunteers',
      tab: 'programs',
    });
    expect(onOpenCustom).toHaveBeenCalledWith('custom:programs:volunteers', 'Volunteers', true);
    expect(setActiveTab).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  it('shows the tab first, then opens the page once the refreshed rail lists it', () => {
    const { rerender, onOpenCustom, setActiveTab } = setup([]);
    fire('mindlight:open-workspace-page', {
      pageId: 'page-9',
      title: 'Volunteers',
      tab: 'programs',
    });
    expect(setActiveTab).toHaveBeenCalledWith('programs');
    expect(onOpenCustom).not.toHaveBeenCalled();
    rerender({ orgId: 'np-1', customList: [volunteers], onOpenCustom, setActiveTab });
    expect(onOpenCustom).toHaveBeenCalledTimes(1);
    expect(onOpenCustom).toHaveBeenCalledWith('custom:programs:volunteers', 'Volunteers', true);
    rerender({ orgId: 'np-1', customList: [{ ...volunteers }], onOpenCustom, setActiveTab });
    expect(onOpenCustom).toHaveBeenCalledTimes(1);
  });

  it('stops waiting for an unlisted page after the wait window', () => {
    vi.useFakeTimers();
    const { rerender, onOpenCustom, setActiveTab } = setup([]);
    fire('mindlight:open-workspace-page', { pageId: 'page-9', tab: 'programs' });
    act(() => {
      vi.advanceTimersByTime(OPEN_PAGE_WAIT_MS + 1);
    });
    rerender({ orgId: 'np-1', customList: [volunteers], onOpenCustom, setActiveTab });
    expect(onOpenCustom).not.toHaveBeenCalled();
  });

  it('flag off: listens to nothing and never returns a ghost', () => {
    flags.preview = false;
    const { result, onOpenCustom, setActiveTab } = setup([volunteers]);
    openPreview();
    fire('mindlight:open-workspace-page', { pageId: 'page-9', tab: 'programs' });
    expect(result.current).toBeNull();
    expect(onOpenCustom).not.toHaveBeenCalled();
    expect(setActiveTab).not.toHaveBeenCalled();
  });
});

describe('GhostRailEntry', () => {
  const ghost = { cardId: 'card-1', name: 'volunteers', colorId: 'events' };

  it('renders nothing without a ghost', () => {
    const { container } = render(
      <GhostRailEntry ghost={null} evening={false} collapsed={false} identityMod={identity} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('draws a fixed, control-free dashed entry with the proposed name and accent', () => {
    render(
      <GhostRailEntry ghost={ghost} evening={false} collapsed={false} identityMod={identity} />,
    );
    const el = screen.getByTestId('v8-rail-ghost-entry');
    expect(el).toHaveClass(v8Styles.riGhost);
    expect(el).toHaveAttribute('role', 'note');
    expect(el).toHaveAccessibleName('volunteers, draft workspace, not created yet');
    expect(el).toHaveAttribute('data-color-id', 'events');
    expect(el).not.toHaveAttribute('title');
    expect(el.style.getPropertyValue('--v8r-accent')).toBe(
      String(
        (identity.customWorkspaceRailVars('events', false) as Record<string, string>)[
          '--v8r-accent'
        ],
      ),
    );
    expect(el).toHaveTextContent('VvolunteersDraft');
    expect(el.querySelector('button, a, input, [tabindex]')).toBeNull();
  });

  it('keeps a tooltip when the rail is condensed and works before identity loads', () => {
    render(<GhostRailEntry ghost={ghost} evening={false} collapsed identityMod={null} />);
    const el = screen.getByTestId('v8-rail-ghost-entry');
    expect(el).toHaveAttribute('title', 'volunteers, draft workspace, not created yet');
    expect(el.style.getPropertyValue('--v8r-accent')).toBe('');
  });
});
