import { describe, expect, it } from 'vitest';
import {
  WorkspaceDrawerShell,
  WorkspaceEmptyState,
  WorkspaceMetricStrip,
  WorkspacePageHeader,
  WorkspaceSectionCard,
  WorkspaceSplitPane,
} from '../index';

describe('Workspace UI Stencils barrel', () => {
  it('exports all six canonical workspace layout stencils', () => {
    expect(typeof WorkspacePageHeader).toBe('function');
    expect(typeof WorkspaceMetricStrip).toBe('function');
    expect(typeof WorkspaceEmptyState).toBe('function');
    expect(typeof WorkspaceSectionCard).toBe('function');
    expect(typeof WorkspaceSplitPane).toBe('function');
    expect(typeof WorkspaceDrawerShell).toBe('function');
  });
});
