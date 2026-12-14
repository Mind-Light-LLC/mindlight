import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// 2026-09-02: nine Events surfaces wrote a token NAME where they meant its
// value: `background: 'T.scrim'`, `'T.successSoft'`, `'T.borderSubtle'`, and a
// single-quoted `'${T.goldSoft}'`. Each is a CSS string the browser discards,
// so the auction scrim, the ticket-quantity chips and the sold-out badges
// painted nothing, and no gate saw it because the literal is valid TypeScript.
// The token module is imported as `T`, so a quoted `T.` followed by a token
// name is never a legitimate value.
const ROOT = join(__dirname, '..');
// Single or double quotes only: a backtick template `${T.x}` is a real read.
const LITERAL = /['"]\$?\{?T\.[a-zA-Z]+\}?['"]/;

const walk = (dir: string, out: string[] = []): string[] => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
};

describe('Events workspace tokens are read, never quoted', () => {
  it('no source file writes a token name as a string literal', () => {
    const offenders: string[] = [];
    for (const file of walk(ROOT)) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (LITERAL.test(line)) offenders.push(`${relative(ROOT, file)}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
