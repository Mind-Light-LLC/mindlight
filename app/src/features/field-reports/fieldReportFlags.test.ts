import { afterEach, describe, expect, it, vi } from 'vitest';

import { isFieldReportReviewEnabled } from './fieldReportFlags';

describe('isFieldReportReviewEnabled', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('defaults ON when the variable is unset: the review surface is the product', () => {
    vi.stubEnv('VITE_FIELD_REPORT_REVIEW', '');
    expect(isFieldReportReviewEnabled()).toBe(true);
  });

  it('stays on for "1"', () => {
    vi.stubEnv('VITE_FIELD_REPORT_REVIEW', '1');
    expect(isFieldReportReviewEnabled()).toBe(true);
  });

  it('hides only on the literal "0"', () => {
    vi.stubEnv('VITE_FIELD_REPORT_REVIEW', '0');
    expect(isFieldReportReviewEnabled()).toBe(false);
  });

  it('any other value leaves it on', () => {
    vi.stubEnv('VITE_FIELD_REPORT_REVIEW', 'false');
    expect(isFieldReportReviewEnabled()).toBe(true);
  });
});
