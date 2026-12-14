import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrgAssertionRow } from '@api';
import { OrgRecordIdentitySection } from './OrgRecordIdentitySection';

describe('OrgRecordIdentitySection', () => {
  afterEach(cleanup);
  it('shows conflation alert, cross-state notice, and Wikidata provenance', () => {
    const base: OrgAssertionRow = {
      id: '1',
      nonprofit_id: 'np-1',
      field_key: 'identity.legal_form',
      value_scalar: 'US-CA:public_benefit_corp',
      valid_from: '2020',
      valid_to: null,
      recorded_at: '2026',
      source_system: 'wikidata',
      provided_or_inferred: 'inferred',
      verification_level: 'L2',
      superseded_by: null,
      supersession_reason: null,
    };
    const facts = new Map<string, OrgAssertionRow>([
      ['identity.legal_form', base],
      [
        'identity.formation_jurisdiction',
        { ...base, field_key: 'identity.formation_jurisdiction', value_scalar: 'US-DE' },
      ],
    ]);
    const a = {
      rows: [...facts.values()],
      factsByKey: facts,
      savingKey: null,
      saveFact: vi.fn(),
      saveFactsBatch: vi.fn(),
      closeFact: vi.fn(),
    };
    render(
      <OrgRecordIdentitySection
        nonprofit={{ id: 'np-1', state: 'CA', legal_entity_type: '501(c)(3)' }}
        editable
        assertions={a}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain('501(c)(3)');
    expect(
      screen
        .getAllByRole('status')
        .some((e) => e.textContent?.includes('Formed in US-DE while headquartered in US-CA')),
    ).toBe(true);
    expect(screen.getByText('Inferred · wikidata')).toBeTruthy();
  });
});
