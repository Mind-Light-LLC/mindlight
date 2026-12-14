/**
 * Pins the async timeout decision, because prose cannot fail a build.
 *
 * `vite.config.js` already carries a long, correct argument for raising the
 * ceiling on a suite whose land runs 280+ files under heavy contention. That
 * argument lived only in a comment for the testing-library half, which is how
 * the 1000ms `waitFor` default survived it and went on failing merges.
 *
 * These assertions exist so that deleting the `configure()` call, or letting a
 * dependency bump reset the default, breaks a test that names the reason rather
 * than reappearing weeks later as one more marginal test failing in one more
 * land.
 */

import { getConfig } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

describe('testing-library async configuration', () => {
  it('gives waitFor room to survive a loaded land, not the 1000ms default', () => {
    // The measured failure was 1117ms, so anything at or near the default puts
    // us straight back where we started.
    expect(getConfig().asyncUtilTimeout).toBeGreaterThan(5_000);
  });

  it('gives up before vitest does, so the DOM is printed rather than a bare timeout', () => {
    // vite.config.js sets testTimeout to 20_000. waitFor must lose first, or the
    // failure message is vitest's generic one and says nothing about the DOM.
    expect(getConfig().asyncUtilTimeout).toBeLessThan(20_000);
  });
});
