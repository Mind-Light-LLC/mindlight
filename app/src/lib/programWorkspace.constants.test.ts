import { describe, expect, it } from 'vitest';
import {
  buildProgramWorkspaceTabId,
  CAMPAIGN_LINKED_PROGRAM_SEED_KEY,
  parseProgramIdFromWorkspaceTab,
  PROGRAM_WORKSPACE_TAB_PREFIX,
} from './programWorkspace.constants';

describe('programWorkspace.constants', () => {
  it('exports the campaign linked program session seed key', () => {
    expect(CAMPAIGN_LINKED_PROGRAM_SEED_KEY).toBe('mindlight_campaign_linked_program_seed');
  });

  describe('buildProgramWorkspaceTabId', () => {
    it('should prepend the correct tab prefix to the program ID', () => {
      expect(buildProgramWorkspaceTabId('prog123')).toBe(`${PROGRAM_WORKSPACE_TAB_PREFIX}prog123`);
      expect(buildProgramWorkspaceTabId('  prog123  ')).toBe(
        `${PROGRAM_WORKSPACE_TAB_PREFIX}  prog123  `,
      );
    });
  });

  describe('parseProgramIdFromWorkspaceTab', () => {
    it('should parse the program ID correctly from a valid tab ID', () => {
      expect(parseProgramIdFromWorkspaceTab(`${PROGRAM_WORKSPACE_TAB_PREFIX}prog123`)).toBe(
        'prog123',
      );
      expect(parseProgramIdFromWorkspaceTab(`${PROGRAM_WORKSPACE_TAB_PREFIX}  prog123  `)).toBe(
        'prog123',
      );
    });

    it('should return null when the tab ID does not start with the correct prefix', () => {
      expect(parseProgramIdFromWorkspaceTab('other-tab:prog123')).toBeNull();
      expect(parseProgramIdFromWorkspaceTab('programs:workspace')).toBeNull();
      expect(parseProgramIdFromWorkspaceTab('')).toBeNull();
    });

    it('should return null when the parsed program ID is empty after trimming', () => {
      expect(parseProgramIdFromWorkspaceTab(PROGRAM_WORKSPACE_TAB_PREFIX)).toBeNull();
      expect(parseProgramIdFromWorkspaceTab(`${PROGRAM_WORKSPACE_TAB_PREFIX}   `)).toBeNull();
    });
  });
});
