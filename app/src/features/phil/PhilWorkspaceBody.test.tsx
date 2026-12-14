import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Phil thread scroller', () => {
  it('shows a scrollbar on the message column', () => {
    const source = readFileSync(resolve('src/features/phil/PhilWorkspaceBody.tsx'), 'utf8');
    expect(source).toContain('data-testid="phil-thread-scroller"');
    expect(source).toContain("scrollbarWidth: 'thin'");
    expect(source).not.toContain("scrollbarWidth: 'none'");
  });
});
