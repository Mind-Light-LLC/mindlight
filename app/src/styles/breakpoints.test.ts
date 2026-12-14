import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BREAKPOINTS, BREAKPOINT_PIXELS, mediaBelow, mediaUp } from './breakpoints';

/**
 * The dashboard shell's stylesheets may only break at the five scale steps
 * (or one pixel under them, for a max-width). Scope is the shell: the frame,
 * the Home view, the Phil island, and the shared workspace chrome. Every
 * other stylesheet under src/features and src/components is held to the same
 * scale by the sibling `breakpoints.features.test.ts` (D1.6c).
 */
const ROOT = process.cwd();
const SHELL_DIRS = [
  'src/features/dashboard',
  'src/features/home',
  'src/features/phil/components/island-dock',
  'src/components/ui/workspace',
];

function cssFiles(dir: string, out: string[] = []): string[] {
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) cssFiles(full, out);
    else if (name.endsWith('.css')) out.push(full);
  }
  return out;
}

const WIDTH_QUERY = /\((?:min|max)-width:\s*(\d+)px\)/g;

describe('breakpoint scale', () => {
  it('is five ascending steps', () => {
    expect(Object.values(BREAKPOINTS)).toEqual([360, 640, 768, 1024, 1280]);
    expect(mediaUp('md')).toBe('(min-width: 768px)');
    expect(mediaBelow('md')).toBe('(max-width: 767px)');
  });

  it('every width media query in the shell stylesheets sits on the scale', () => {
    const offenders: string[] = [];
    const files = SHELL_DIRS.flatMap((dir) => cssFiles(resolve(ROOT, dir)));
    expect(files.length, 'the shell stylesheets must be found').toBeGreaterThan(0);
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(WIDTH_QUERY)) {
        const px = Number(match[1]);
        if (!BREAKPOINT_PIXELS.includes(px)) {
          offenders.push(`${relative(ROOT, file)}: ${match[0]}`);
        }
      }
    }
    expect(offenders, 'off-scale breakpoints in the shell').toEqual([]);
  });
});
