import { describe, expect, it } from 'vitest';
import { semantic, tint, workspaceAccent } from '@styles/palette';
import {
  PILLAR_ACCENT_HEX,
  domainAccentStyleVars,
  pillarAccentStyleVars,
  readBlockPillarAccent,
  resolveBlockDomainAccent,
  resolveDomainAccentHex,
} from './philBlockAccent';

describe('philBlockAccent', () => {
  it('reads only valid pillar accents and ignores unknown or missing values', () => {
    expect(readBlockPillarAccent({ accent: 'financials' })).toBe('financials');
    expect(readBlockPillarAccent({ accent: 'donors' })).toBe('donors');
    expect(readBlockPillarAccent({ accent: 'grants' })).toBe('grants');
    expect(readBlockPillarAccent({ accent: 'programs' })).toBe('programs');
    expect(readBlockPillarAccent({ accent: 'compliance' })).toBe('compliance');
    expect(readBlockPillarAccent({ accent: 'unknown' })).toBeUndefined();
    expect(readBlockPillarAccent({})).toBeUndefined();
  });

  it('infers pillar accents from citations, caption, title, and columns when accent is omitted', () => {
    expect(
      readBlockPillarAccent({
        citations: [{ kind: 'grant_application' }],
      }),
    ).toBe('grants');
    expect(
      readBlockPillarAccent({
        citations: [{ kind: 'transaction' }],
      }),
    ).toBe('financials');
    expect(
      readBlockPillarAccent({
        citations: [{ kind: 'donation' }],
      }),
    ).toBe('donors');
    expect(
      readBlockPillarAccent({
        citations: [{ kind: 'program' }],
      }),
    ).toBe('programs');
    expect(
      readBlockPillarAccent({
        caption: 'Form 990 compliance filings',
      }),
    ).toBe('compliance');
    expect(
      readBlockPillarAccent({
        title: 'Active grant deadlines',
      }),
    ).toBe('grants');
    expect(
      readBlockPillarAccent({
        columns: ['Fund', 'Balance'],
      }),
    ).toBe('financials');
    expect(
      readBlockPillarAccent({
        columns: ['Item', 'Notes'],
      }),
    ).toBeUndefined();
    // Explicit accent wins over inferred signals.
    expect(
      readBlockPillarAccent({
        accent: 'donors',
        caption: 'Active grant deadlines',
      }),
    ).toBe('donors');
  });

  it('maps each pillar accent to its canonical CSS custom property', () => {
    expect(pillarAccentStyleVars('financials')).toEqual({
      '--phil-block-accent': PILLAR_ACCENT_HEX.financials,
    });
    expect(pillarAccentStyleVars('donors')).toEqual({
      '--phil-block-accent': PILLAR_ACCENT_HEX.donors,
    });
    expect(pillarAccentStyleVars('grants')).toEqual({
      '--phil-block-accent': PILLAR_ACCENT_HEX.grants,
    });
    expect(pillarAccentStyleVars('programs')).toEqual({
      '--phil-block-accent': PILLAR_ACCENT_HEX.programs,
    });
    expect(pillarAccentStyleVars('compliance')).toEqual({
      '--phil-block-accent': PILLAR_ACCENT_HEX.compliance,
    });
  });

  it('resolves domain accents from accent, room, targetTab, target, provider, and stepKey', () => {
    expect(resolveDomainAccentHex('grants:pipeline')).toBe(workspaceAccent.grants);
    expect(resolveDomainAccentHex('verification')).toBe(workspaceAccent.verification);
    expect(resolveDomainAccentHex('cases')).toBe(semantic.info);

    const fin = resolveBlockDomainAccent({ stepKey: 'connect_accounting', provider: 'quickbooks' });
    expect(fin).toEqual({
      domain: 'financials',
      hex: workspaceAccent.financials,
      soft: tint(workspaceAccent.financials, 0.12),
      border: tint(workspaceAccent.financials, 0.28),
    });

    const donor = resolveBlockDomainAccent({ action: { targetTab: 'donors:crm' } });
    expect(donor?.domain).toBe('donors');
    expect(donor?.hex).toBe(workspaceAccent.donors);

    const vars = domainAccentStyleVars(fin);
    expect(vars).toEqual({
      '--phil-block-accent': workspaceAccent.financials,
      '--phil-block-accent-soft': tint(workspaceAccent.financials, 0.12),
      '--phil-block-accent-border': tint(workspaceAccent.financials, 0.28),
    });
  });
});
