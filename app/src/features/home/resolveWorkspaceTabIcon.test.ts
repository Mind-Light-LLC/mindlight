import { describe, expect, it } from 'vitest';
import { FileText, Layers, Megaphone, DollarSign } from 'lucide-react';
import { resolveWorkspaceTabIcon } from './resolveWorkspaceTabIcon';

describe('resolveWorkspaceTabIcon', () => {
  it('returns the same icons as the workspace sidebar nav', () => {
    expect(resolveWorkspaceTabIcon('programs')).toBe(Layers);
    expect(resolveWorkspaceTabIcon('campaigns')).toBe(Megaphone);
    expect(resolveWorkspaceTabIcon('grants')).toBe(FileText);
    expect(resolveWorkspaceTabIcon('financials')).toBe(DollarSign);
  });
});
