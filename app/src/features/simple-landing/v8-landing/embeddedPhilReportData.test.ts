import { describe, expect, it } from 'vitest';
import { HOME_ROOM_SPEC } from './communityCenterHomeFinances';
import { resolveReportSpec } from './embeddedPhilReportData';

describe('embeddedPhilReportData', () => {
  it('resolves foundation and nonprofit report specs', () => {
    expect(resolveReportSpec('foundations', HOME_ROOM_SPEC).title).toContain('Docket');
    expect(resolveReportSpec('staff', HOME_ROOM_SPEC).title).toContain('Board Finance');
  });
});
