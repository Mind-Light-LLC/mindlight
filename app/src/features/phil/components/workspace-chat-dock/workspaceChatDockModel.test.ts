import { describe, expect, it } from 'vitest';
import {
  WORKSPACE_CHAT_DOCK_TAB_IDS,
  isWorkspaceChatDockTab,
  rootWorkspaceTabId,
  workspaceChatDockLabelForTab,
  workspaceTabEntityId,
} from './workspaceChatDockModel';

describe('workspaceChatDockModel', () => {
  it('mirrors the chat into every work window, including suffixed detail tabs', () => {
    for (const id of WORKSPACE_CHAT_DOCK_TAB_IDS) {
      expect(isWorkspaceChatDockTab(id), `${id} must mirror the chat`).toBe(true);
    }
    expect(isWorkspaceChatDockTab('grants:abc-123')).toBe(true);
    expect(isWorkspaceChatDockTab('financials:overview')).toBe(true);
  });

  it('excludes windows that host their own copy of the conversation', () => {
    // Home embeds the dock in its resizable split; phil IS the full view.
    expect(isWorkspaceChatDockTab('home')).toBe(false);
    expect(isWorkspaceChatDockTab('phil')).toBe(false);
    // Program Workspace embeds its own PhilView sub-tab — two live chat
    // mounts must never coexist on one screen.
    expect(isWorkspaceChatDockTab('programs:workspace:prog-1')).toBe(false);
    // But the plain programs window mirrors normally.
    expect(isWorkspaceChatDockTab('programs')).toBe(true);
  });

  it('excludes non-work windows and the tabs that do not host the dock', () => {
    for (const id of ['team', 'settings', 'platform-admin', 'events', 'volunteers']) {
      expect(isWorkspaceChatDockTab(id), `${id} must not mirror the chat`).toBe(false);
    }
    expect(isWorkspaceChatDockTab(null)).toBe(false);
    expect(isWorkspaceChatDockTab('')).toBe(false);
  });

  it('reduces suffixed tab ids to their root segment', () => {
    expect(rootWorkspaceTabId('grants:abc')).toBe('grants');
    expect(rootWorkspaceTabId('programs:workspace:1')).toBe('programs');
    expect(rootWorkspaceTabId('home')).toBe('home');
    expect(rootWorkspaceTabId(null)).toBe('');
  });

  it('labels windows for the dock chip, falling back to a titleized root', () => {
    expect(workspaceChatDockLabelForTab('financials')).toBe('Finance');
    expect(workspaceChatDockLabelForTab('grants:abc')).toBe('Grants');
    expect(workspaceChatDockLabelForTab('home')).toBe('Home');
    expect(workspaceChatDockLabelForTab('zeta')).toBe('Zeta');
    expect(workspaceChatDockLabelForTab(undefined)).toBe('Workspace');
  });
});

describe('workspaceTabEntityId', () => {
  const APPLICATION_ID = '4f1c2a90-8b3e-4d21-9c77-1a5e6b0d2f88';

  it('extracts the record id when the second segment is shaped like one', () => {
    expect(workspaceTabEntityId(`grants:${APPLICATION_ID}`)).toBe(APPLICATION_ID);
    expect(workspaceTabEntityId(`donors:${APPLICATION_ID.toUpperCase()}`)).toBe(
      APPLICATION_ID.toUpperCase(),
    );
  });

  /**
   * The regression this function shipped between 2026-09-02 and 2026-09-04.
   *
   * D1.5b put every workspace's sub-tab in `?tab=<workspace>:<subTab>`, the
   * same two-segment form a record used, and this parser still returned
   * segment two unconditionally. So standing on the Donors Segments board
   * told the Edge a record with id "segments" was open, and the prompt
   * instructed the model to resolve "this one" against it.
   *
   * Every id below is a real navigable surface, i.e. a place a user is
   * routinely standing while they talk to Phil.
   */
  it('never reads a sub-tab id as an open record', () => {
    for (const id of [
      'grants:applications',
      'grants:library',
      'grants:playbooks',
      'grants:approvals',
      'grants:audit',
      'donors:today',
      'donors:directory',
      'donors:segments',
      'donors:briefs',
      'donors:activity',
      'programs:directory',
      'programs:templates',
      'programs:campaigns',
      'financials:overview',
      'financials:income',
      'financials:spending',
      // Visible but not navigable, so absent from PHIL_NAVIGABLE_SURFACES: a
      // vocabulary allowlist would have missed these, the shape rule does not.
      'financials:receipts',
      'financials:mappings',
      'programs:outcomes',
    ]) {
      expect(workspaceTabEntityId(id), `${id} is a sub-tab, not a record`).toBeNull();
    }
  });

  it('returns null for bare tabs, deep surface routes, and blanks', () => {
    expect(workspaceTabEntityId('grants')).toBeNull();
    expect(workspaceTabEntityId(`programs:workspace:${APPLICATION_ID}`)).toBeNull();
    expect(workspaceTabEntityId('grants: ')).toBeNull();
    expect(workspaceTabEntityId('')).toBeNull();
    expect(workspaceTabEntityId(null)).toBeNull();
    expect(workspaceTabEntityId(undefined)).toBeNull();
  });
});
