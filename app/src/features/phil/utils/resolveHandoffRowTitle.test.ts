import { describe, expect, it } from 'vitest';
import { resolveHandoffRowTitle } from './resolveHandoffRowTitle';

describe('resolveHandoffRowTitle', () => {
  it('prefers label when present', () => {
    expect(resolveHandoffRowTitle({ label: 'Job router', name: 'other' }, 'Tool')).toBe(
      'Job router',
    );
  });

  it('uses name when label is missing (v2 tool trace)', () => {
    expect(resolveHandoffRowTitle({ name: 'list_open_grants', ok: true }, 'Tool')).toBe(
      'List Open Grants',
    );
  });

  it('falls back to toolName, slug, toolId', () => {
    expect(resolveHandoffRowTitle({ toolName: 'fetch_sources' }, 'Tool')).toBe('Fetch Sources');
    expect(resolveHandoffRowTitle({ slug: 'my_tool' }, 'Tool')).toBe('My Tool');
    expect(resolveHandoffRowTitle({ toolId: 'policy.x' }, 'Tool')).toBe('Policy.X');
  });

  it('uses emptyFallback when nothing matches', () => {
    expect(resolveHandoffRowTitle({}, 'Tool')).toBe('Tool');
    expect(resolveHandoffRowTitle({}, 'Research step')).toBe('Research step');
  });
});
