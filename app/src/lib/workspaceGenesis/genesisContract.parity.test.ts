/**
 * Drift guard for the browser mirror of the Edge Workspace Genesis contract.
 *
 * Reads `supabase/functions/_shared/workspaceGenesis/contract.ts` as text and
 * verifies every closed list, numeric limit, and key pattern matches the
 * browser mirror in `genesisContract.ts` and the live visual identity catalog.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WORKSPACE_COLOR_OPTIONS, WORKSPACE_ICON_OPTIONS } from '../workspaceVisualIdentity';
import * as mirror from './genesisContract';

const EDGE_FILE = resolve(
  __dirname,
  '../../../supabase/functions/_shared/workspaceGenesis/contract.ts',
);

function edgeLists(source: string): Map<string, string[]> {
  const lists = new Map<string, string[]>();
  for (const m of source.matchAll(/export const (GENESIS_[A-Z_]+) = \[([\s\S]*?)\] as const;/g)) {
    lists.set(
      m[1],
      [...m[2].matchAll(/'([^']+)'/g)].map((v) => v[1]),
    );
  }
  return lists;
}

function edgeNumbers(source: string): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const m of source.matchAll(/export const (GENESIS_[A-Z_]+) = (\d+)( as const)?;/g)) {
    numbers.set(m[1], Number(m[2]));
  }
  return numbers;
}

function edgeRegex(source: string, name: string): string | null {
  const match = new RegExp(`export const ${name} = (\\/[^\\n]+\\/[a-z]*);`).exec(source);
  return match ? match[1] : null;
}

const edgeSource = readFileSync(EDGE_FILE, 'utf8');
const mirrorValues = mirror as unknown as Record<string, unknown>;

describe('genesisContract mirrors the Edge workspaceGenesis contract', () => {
  it('reads non-empty lists and limits from the Edge file', () => {
    expect(edgeLists(edgeSource).size).toBeGreaterThanOrEqual(8);
    expect(edgeNumbers(edgeSource).size).toBeGreaterThanOrEqual(12);
  });

  it('carries every Edge closed list in the exact same order', () => {
    for (const [name, values] of edgeLists(edgeSource)) {
      expect(mirrorValues[name], name).toEqual(values);
    }
  });

  it('carries every Edge numeric limit with the same value', () => {
    for (const [name, value] of edgeNumbers(edgeSource)) {
      expect(mirrorValues[name], name).toBe(value);
    }
  });

  it('carries the same GENESIS_CARD_KEY_PATTERN regex', () => {
    const edgePattern = edgeRegex(edgeSource, 'GENESIS_CARD_KEY_PATTERN');
    expect(edgePattern).not.toBeNull();
    expect(mirror.GENESIS_CARD_KEY_PATTERN.toString()).toBe(edgePattern);
  });

  it('declares no GENESIS_ list or limit that the Edge file lacks', () => {
    const edgeNames = new Set([
      ...edgeLists(edgeSource).keys(),
      ...edgeNumbers(edgeSource).keys(),
      'GENESIS_CARD_KEY_PATTERN',
    ]);
    const mirrorNames = Object.keys(mirrorValues).filter((name) => name.startsWith('GENESIS_'));
    expect(mirrorNames.filter((name) => !edgeNames.has(name))).toEqual([]);
  });

  it('matches WORKSPACE_ICON_OPTIONS and WORKSPACE_COLOR_OPTIONS exactly', () => {
    expect(mirror.GENESIS_ICON_IDS).toEqual(WORKSPACE_ICON_OPTIONS.map((opt) => opt.id));
    expect(mirror.GENESIS_COLOR_IDS).toEqual(WORKSPACE_COLOR_OPTIONS.map((opt) => opt.id));
  });
});
