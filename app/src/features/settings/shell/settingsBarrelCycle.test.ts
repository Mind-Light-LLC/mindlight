import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A regression guard for a cycle that the browser bundler hid.
 *
 * `shell/index.ts` is where the settings panels get `SETTINGS_THEME`. If the
 * barrel ALSO re-exports something that imports those panels, the graph closes:
 *
 *     shell/index.ts -> renderSettingsPanel -> billing/PlanDetail -> shell/index.ts
 *
 * A panel that dereferences the theme at module scope then reads `undefined`.
 * `PlanDetail`'s `colHeadStyle` does, and evaluating the barrel outside the
 * browser threw "Cannot read properties of undefined (reading 'muted')".
 *
 * Asserted on the SOURCE rather than by importing, because the failure is an
 * evaluation-order accident: an import-based test can pass under one module
 * graph and fail under another, which is precisely how this survived.
 */
describe('settings shell barrel', () => {
  const barrel = readFileSync(join(__dirname, 'index.ts'), 'utf8');

  it('does not re-export the panel router, which would import every panel back', () => {
    const exportLines = barrel
      .split('\n')
      .filter((line) => line.trim().startsWith('export'))
      .join('\n');
    expect(exportLines).not.toMatch(/renderSettingsPanel/);
  });

  it('still exports the theme the panels import from it', () => {
    expect(barrel).toMatch(/export \{[^}]*SETTINGS_THEME/);
  });
});
