import { describe, expect, it } from 'vitest';
import type { ClientJurisdictionObligation } from '@/lib/jurisdiction';

describe('discoveryRetiredCompat', () => {
  it('retains type compatibility with jurisdiction obligations', () => {
    const obligation: Pick<ClientJurisdictionObligation, 'id'> = { id: 'us_irs_990' };
    expect(obligation.id).toBe('us_irs_990');
  });
});
