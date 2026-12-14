import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(process.cwd(), 'src');

const ALLOW_SLICE = new Set(['src/lib/orgLocalDate.ts']);

function sourceFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (entry === 'node_modules') continue;
      found.push(...sourceFiles(path));
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry)) continue;
    if (/\.test\.(ts|tsx)$/.test(entry)) continue;
    found.push(path);
  }
  return found;
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

describe('native date and time entry is banned', () => {
  const violations: string[] = [];
  for (const file of sourceFiles(SRC)) {
    const rel = relative(process.cwd(), file).split('\\').join('/');
    const code = stripComments(readFileSync(file, 'utf8'));
    if (!ALLOW_SLICE.has(rel) && /toISOString\(\)\.slice\(\s*0\s*,\s*10\s*\)/.test(code)) {
      violations.push(`${rel}: toISOString().slice(0, 10) outside orgLocalDate`);
    }
    if (/type\s*=\s*['"](?:date|time|datetime-local)['"]/.test(code)) {
      violations.push(`${rel}: native date or time input`);
    }
    if (/type\s*=\s*\{\s*['"](?:date|time|datetime-local)['"]\s*\}/.test(code)) {
      violations.push(`${rel}: native date or time input`);
    }
    if (/\?\s*['"](?:date|datetime-local)['"]/.test(code)) {
      violations.push(`${rel}: date or datetime-local chosen as an input type`);
    }
    if (/type === 'date' \? field\.type/.test(code)) {
      violations.push(`${rel}: date field type passed through to an input`);
    }
  }

  it('keeps production source on DatePicker, TimePicker, and orgLocalDate', () => {
    expect(violations).toEqual([]);
  });
});
