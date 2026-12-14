import { describe, expect, it } from 'vitest';
import { build990Data, buildForm990Sections, fmt } from './form990Utils';

describe('form990Utils', () => {
  it('formats currency with fmt', () => {
    expect(fmt(1250)).toBe('$1,250');
    expect(fmt(null)).toBe('$0');
  });

  it('builds 990 data and sections from empty inputs', () => {
    const data = build990Data({
      nonprofit: { name: 'Hope Org' },
      transactions: [],
      donations: [],
      grants: [],
      accounts: [],
    });
    const sections = buildForm990Sections(data);
    expect(sections.length).toBeGreaterThan(0);
  });
});
