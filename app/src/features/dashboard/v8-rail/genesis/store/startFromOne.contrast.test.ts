import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS_FILES = [
  'src/features/dashboard/v8-rail/genesis/store/storePane.module.css',
  'src/components/ui/storePrimitives.module.css',
];

describe('Store pane contrast guard', () => {
  it('never uses #15803d as a direct text color in store CSS modules', () => {
    for (const relPath of CSS_FILES) {
      const css = readFileSync(resolve(process.cwd(), relPath), 'utf8');
      // `#15803d` is allowed only in background color-mix or icon-specific custom properties (--*-icon)
      const directTextColor = /(?:^|[;{\s])color:\s*#15803d\b/i;
      expect(css, `${relPath} must not set text color to #15803d`).not.toMatch(directTextColor);

      const okInkToken = /--(?:gs|sp)-ok-ink:\s*#15803d\b/i;
      expect(css, `${relPath} ok-ink token must use #166534, not #15803d`).not.toMatch(okInkToken);
    }
  });
});
