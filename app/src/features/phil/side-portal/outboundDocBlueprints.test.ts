import { describe, expect, it } from 'vitest';
import { resolveOutboundDocBlueprint } from './outboundDocBlueprints';
import { OUTBOUND_DOC_OPTIONS } from './outboundDocTemplates';

describe('outboundDocBlueprints', () => {
  it('resolves non-empty body and prompt for every outbound document kind', () => {
    for (const opt of OUTBOUND_DOC_OPTIONS) {
      const bp = resolveOutboundDocBlueprint(opt.kind, 'San Lorenzo Family Help Center');
      expect(bp.title).toBe(opt.title);
      expect(bp.body).toContain('San Lorenzo Family Help Center');
      expect(bp.prompt.length).toBeGreaterThan(20);
    }
  });
});
