import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The receipt door is the sole producer (DASHBOARD_CONTRACT C4, DR-007).
 *
 * `npm run receipt:gate` ratchets the files that produce a toast OUTSIDE the
 * door: a raw `show-toast` dispatch, or a private `*Toast` binding. It never
 * counted the other convention this repo had, a `showToast` callback built once
 * at the dashboard root and drilled as a prop and a context field into 62
 * files. D1.3a, D1.3b and D1.3c deleted every one of those; this pins the zero,
 * because the ratchet cannot see this shape and a single new
 * `showToast={...}` would otherwise reintroduce the second convention silently.
 *
 * What counts: `showToast` used as a prop, a field, a call, or a binding, in
 * any non-test file under `src/`, other than the door itself (whose internal
 * `showToast` is the one implementation). Prose in a comment that merely names
 * the old prop (in backticks, say) does not match: the pattern needs the token
 * to be followed by `=`, `:`, `(`, `,` or `?.`, which is how a prop, a field, a
 * call or a destructure spells it.
 */
const ROOT = join(process.cwd(), 'src');
const DOOR = join('src', 'components', 'ui', 'Toast.tsx');
const PRODUCER = /\bshowToast\s*(?:[=:(,]|\?\.)/;

function offenders(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      offenders(full, found);
      continue;
    }
    if (!/\.tsx?$/.test(entry) || /\.test\.tsx?$/.test(entry) || /\.d\.ts$/.test(entry)) continue;
    const rel = relative(process.cwd(), full);
    if (rel === DOOR) continue;
    if (PRODUCER.test(readFileSync(full, 'utf8'))) found.push(rel);
  }
  return found;
}

describe('the receipt door is the sole producer', () => {
  it('finds no showToast prop, field, call or binding anywhere under src/ but the door', () => {
    expect(offenders(ROOT)).toEqual([]);
  });

  it('would catch each shape a prop-drilled showToast took', () => {
    for (const shape of [
      'showToast={showToast}',
      'showToast: (message: string) => void;',
      "showToast('Saved', 'success');",
      "showToast?.('Saved');",
      'const { refresh, showToast, isOwner } = useWorkspaceData();',
      'function showToast(message) {}',
    ]) {
      expect(PRODUCER.test(shape), shape).toBe(true);
    }
    expect(PRODUCER.test('// this view took `showToast` as a prop until 2026-09-02')).toBe(false);
  });
});
