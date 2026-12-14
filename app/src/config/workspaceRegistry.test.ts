import { describe, expect, it } from 'vitest';
import { DEFAULT_DASHBOARD_TAB } from '@lib/dashboardTabs';
import { resolveWorkspaceId } from './workspaceDescriptors';
import { getWorkspaceDescriptor } from './workspaceRegistry';

/**
 * Phil is the signed-in home (2026-10-04). The default tab must resolve to a
 * real workspace body, or a first visit lands on "Module Not Found"; and that
 * body is the Phil page itself, addressed with its full tab id like every
 * other entry.
 */
describe('the phil workspace (signed-in home)', () => {
  it('is what the default tab resolves to', () => {
    const descriptor = getWorkspaceDescriptor(resolveWorkspaceId(DEFAULT_DASHBOARD_TAB));
    expect(descriptor?.id).toBe('phil');
  });

  it('renders the Phil page body with the full tab address', () => {
    const descriptor = getWorkspaceDescriptor('phil');
    expect(descriptor?.boundary).toBe('Phil AI');
    expect(descriptor?.body).toBeDefined();
    expect(descriptor?.params?.('phil')).toEqual({ routeTabId: 'phil' });
  });

  it('keeps Home registered, so the More group and old bookmarks still open it', () => {
    expect(getWorkspaceDescriptor('home')?.id).toBe('home');
  });
});

/**
 * Chats workspace removed under D-2026-12-09b: no `chats` descriptor exists in
 * the registry, while `phil` remains registered as its own body.
 */
describe('retired chats workspace (D-2026-12-09b)', () => {
  it('registers no chats workspace body', () => {
    expect(getWorkspaceDescriptor('chats')).toBeUndefined();
  });

  it('keeps phil registered as its own body', () => {
    expect(resolveWorkspaceId('phil')).toBe('phil');
    expect(getWorkspaceDescriptor('phil')?.id).toBe('phil');
  });
});
