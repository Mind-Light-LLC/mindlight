import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(__dirname, '../..');

const DELETED_LEGACY_UI_DOCS = [
  '.agent/standards/typography-system.md',
  'docs/product/design-stencils/00-foundation.md',
  'docs/product/design-stencils/campaigns.md',
  'docs/product/design-stencils/donors.md',
  'docs/product/design-stencils/events.md',
  'docs/product/design-stencils/financials.md',
  'docs/product/design-stencils/grants-trail.md',
  'docs/product/design-stencils/grants.md',
  'docs/product/design-stencils/home.md',
  'docs/product/design-stencils/phil.md',
  'docs/product/design-stencils/programs.md',
  'docs/product/design-stencils/settings.md',
  'docs/product/design-stencils/team.md',
  'docs/product/design-stencils/verification.md',
  'docs/product/design-stencils/volunteers.md',
];

const UNCOMPILED_TAILWIND_RE =
  /\b(?:(?:bg|text|border|from|to|divide)-(?:slate|emerald|amber|rose|indigo|sky|red|blue)-\S+|(?:px|py|pt|pb|pl|pr|p|m|mt|mb|gap)-\d+\.\d+\b|space-[xy]-\S+|divide-[xy]\b|top-1\/2|-translate-[xy]-1\/2|(?:text|bg|border|z|rounded|min-w|min-h)-\[[^\]]+\])\b/;

function walkTsx(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
      walkTsx(full, out);
    } else if (
      entry.name.endsWith('.tsx') &&
      !entry.name.includes('.test.') &&
      !entry.name.includes('.spec.')
    ) {
      out.push(full);
    }
  }
  return out;
}

describe('Single Mind Light UI standard across all disciplines (DR-012, UI-COMP-08, D-2026-12-07a)', () => {
  it('keeps superseded prose UI standards and hand-written workspace stencils deleted', () => {
    for (const rel of DELETED_LEGACY_UI_DOCS) {
      expect(existsSync(path.join(ROOT, rel)), `${rel} must remain deleted`).toBe(false);
    }
    expect(existsSync(path.join(ROOT, '.claude/rules/ui-standard.md'))).toBe(true);
  });

  it('renders docs/ui-standard.md directly from config/design/ui-standard.yaml (v2)', () => {
    const doc = readFileSync(path.join(ROOT, 'docs/ui-standard.md'), 'utf8');
    expect(doc.startsWith('<!-- Rendered from config/design/ui-standard.yaml')).toBe(true);
    expect(doc).toContain('### UI-COMP-08 No uncompiled utility classes or raw browser controls');
  });

  it('removes Integrations from Settings navigation while keeping Vault under Organization', () => {
    const navModel = readFileSync(
      path.join(ROOT, 'src/features/settings/shell/settingsNavModel.ts'),
      'utf8',
    );
    expect(navModel).not.toMatch(/panel:\s*'integrations'/);
    expect(navModel).toMatch(/panel:\s*'vault'/);
  });

  it('forbids uncompiled Tailwind utility classes across every non-test .tsx file in src/', () => {
    const offenders: string[] = [];
    for (const file of walkTsx(path.join(ROOT, 'src'))) {
      const content = readFileSync(file, 'utf8');
      const m = content.match(UNCOMPILED_TAILWIND_RE);
      if (m) {
        offenders.push(`${path.relative(ROOT, file)} (${m[0]})`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
