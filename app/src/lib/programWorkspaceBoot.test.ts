import { describe, expect, it, beforeEach } from 'vitest';
import {
  writeProgramWorkspaceBoot,
  peekProgramWorkspaceBoot,
  consumeProgramWorkspaceBoot,
  consumePhilProgramWorkspaceBootstrap,
} from './programWorkspaceBoot';
import { PROGRAM_WORKSPACE_BOOT_STORAGE_KEY } from './programWorkspace.constants';

describe('programWorkspaceBoot', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('writes and peeks a valid payload', () => {
    const payload = {
      programId: 'p123',
      tab: 'overview' as const,
      philSetup: true,
    };

    writeProgramWorkspaceBoot(payload);

    const raw = sessionStorage.getItem(PROGRAM_WORKSPACE_BOOT_STORAGE_KEY);
    expect(raw).not.toBeNull();

    const parsed = JSON.parse(raw!);
    expect(parsed.programId).toBe('p123');
    expect(parsed.tab).toBe('overview');
    expect(parsed.philSetup).toBe(true);
    expect(parsed.ts).toBeTypeOf('number');

    // Peeking with the correct ID should return the payload
    const peeked = peekProgramWorkspaceBoot('p123');
    expect(peeked).not.toBeNull();
    expect(peeked?.programId).toBe('p123');
    expect(peeked?.tab).toBe('overview');
    expect(peeked?.philSetup).toBe(true);
  });

  it('returns null when peeking with mismatched or empty program ID', () => {
    writeProgramWorkspaceBoot({
      programId: 'p123',
      tab: 'spine' as const,
    });

    expect(peekProgramWorkspaceBoot('different-id')).toBeNull();
    expect(peekProgramWorkspaceBoot('')).toBeNull();
    expect(peekProgramWorkspaceBoot('  ')).toBeNull();
  });

  it('clears invalid tabs when peeking', () => {
    // Write an invalid tab directly to sessionStorage to simulate corrupt data
    sessionStorage.setItem(
      PROGRAM_WORKSPACE_BOOT_STORAGE_KEY,
      JSON.stringify({
        programId: 'p123',
        tab: 'invalid-tab-name',
      }),
    );

    const peeked = peekProgramWorkspaceBoot('p123');
    expect(peeked).not.toBeNull();
    expect(peeked?.programId).toBe('p123');
    expect(peeked?.tab).toBeUndefined(); // Invalid tab should be stripped
  });

  it('consumes payload correctly', () => {
    writeProgramWorkspaceBoot({
      programId: 'p123',
      tab: 'artifacts' as const,
    });

    const consumed = consumeProgramWorkspaceBoot('p123');
    expect(consumed).not.toBeNull();
    expect(consumed?.programId).toBe('p123');
    expect(consumed?.tab).toBe('artifacts');

    // After consuming, peeking or consuming again should return null
    expect(peekProgramWorkspaceBoot('p123')).toBeNull();
    expect(consumeProgramWorkspaceBoot('p123')).toBeNull();
    expect(sessionStorage.getItem(PROGRAM_WORKSPACE_BOOT_STORAGE_KEY)).toBeNull();
  });

  it('handles consumePhilProgramWorkspaceBootstrap helper', () => {
    writeProgramWorkspaceBoot({
      programId: 'p123',
      philSetup: true,
    });

    const isPhilSetup = consumePhilProgramWorkspaceBootstrap('p123');
    expect(isPhilSetup).toBe(true);

    // After bootstrap consumption, storage is cleaned
    expect(sessionStorage.getItem(PROGRAM_WORKSPACE_BOOT_STORAGE_KEY)).toBeNull();

    // Writes another one with philSetup as false
    writeProgramWorkspaceBoot({
      programId: 'p123',
      philSetup: false,
    });

    expect(consumePhilProgramWorkspaceBootstrap('p123')).toBe(false);
  });
});
