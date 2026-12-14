import { describe, expect, it } from 'vitest';
import {
  PROGRAM_WORKSPACE_SECTION_ORDER,
  PROGRAM_WORKSPACE_VIEWS,
  SECTION_DOM_ID,
  viewForProgramWorkspaceTab,
  type ProgramWorkspaceTabId,
} from './programWorkspaceTabs';

/**
 * The deep-link contract, which is the thing the one-page change could break
 * silently. Boot payloads, Phil citation jumps and durable per-program state all
 * store tab ids; the workspace now scrolls to a section instead of mounting a
 * view, so every stored id must still resolve to a real, present section.
 */

const LEGACY_TAB_IDS: ProgramWorkspaceTabId[] = [
  'home',
  'overview',
  'spine',
  'artifacts',
  'campaigns',
  'activity',
  'sources',
];

describe('program workspace sections', () => {
  it('section order matches the 5 section nav entries including Finances', () => {
    expect(PROGRAM_WORKSPACE_VIEWS).toEqual([
      { id: 'canvas', label: 'Today' },
      { id: 'cases', label: 'Cases' },
      { id: 'field', label: 'Field' },
      { id: 'records', label: 'Record' },
      { id: 'finances', label: 'Finances' },
    ]);
    expect(PROGRAM_WORKSPACE_SECTION_ORDER).toEqual(PROGRAM_WORKSPACE_VIEWS.map((v) => v.id));
    expect(viewForProgramWorkspaceTab('campaigns')).toBe('finances');
  });

  it('every section has a DOM id, and no extras', () => {
    expect(Object.keys(SECTION_DOM_ID).sort()).toEqual([...PROGRAM_WORKSPACE_SECTION_ORDER].sort());
  });

  it('DOM ids are unique, so scrollIntoView cannot land on the wrong section', () => {
    const ids = Object.values(SECTION_DOM_ID);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every LEGACY tab id still resolves to a section that exists', () => {
    // This is the assertion that protects saved deep links. If someone renames a
    // section id, this fails rather than shipping links that scroll nowhere.
    for (const tab of LEGACY_TAB_IDS) {
      const section = viewForProgramWorkspaceTab(tab);
      expect(PROGRAM_WORKSPACE_SECTION_ORDER).toContain(section);
      expect(SECTION_DOM_ID[section]).toBeTruthy();
    }
  });

  it('the spine deep link lands on the section that actually holds the spine', () => {
    // The facts drawer (spine) lives on Record.
    expect(viewForProgramWorkspaceTab('spine')).toBe('records');
  });

  it('the first section is the default landing target', () => {
    expect(PROGRAM_WORKSPACE_SECTION_ORDER[0]).toBe('canvas');
  });
});
