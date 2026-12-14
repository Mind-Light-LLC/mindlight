import { describe, expect, it } from 'vitest';
import { PhilWorkspaceShell } from './PhilViewWorkspace';

describe('PhilWorkspaceShell', () => {
  it('exports the workspace shell component', () => {
    expect(typeof PhilWorkspaceShell).toBe('function');
  });
});
