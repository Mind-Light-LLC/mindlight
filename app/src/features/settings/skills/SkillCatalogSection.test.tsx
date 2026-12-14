import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { SkillEntry, UseSkillCatalogResult } from '@features/skills';
import { SkillCatalogSection } from './SkillCatalogSection';

const catalog = vi.hoisted(() => ({ current: null as UseSkillCatalogResult | null }));

vi.mock('@features/skills', () => ({
  useSkillCatalog: () => catalog.current,
}));

const skill: SkillEntry = {
  name: 'list_open_grants',
  label: 'List Open Grants',
  description: 'Lists open grants.',
  details: 'Lists open grants.',
  domain: 'grants',
  access: 'read',
  risk: 'read_only',
  inputs: [],
  actionName: null,
  searchText: 'list open grants',
};

afterEach(() => {
  cleanup();
  catalog.current = null;
});

describe('SkillCatalogSection', () => {
  it('says it is loading, not that nothing is available, while the catalog loads', () => {
    catalog.current = { groups: [], flat: [], totalAvailable: 0, loading: true };
    render(<SkillCatalogSection />);
    expect(screen.getByRole('status').textContent).toBe('Loading what Phil can do.');
    expect(screen.queryByText(/No capabilities are available/)).toBeNull();
    expect(screen.queryByText(/The 0 capabilities/)).toBeNull();
  });

  it('renders the grouped capabilities and the count once the catalog has loaded', () => {
    catalog.current = {
      groups: [{ domain: 'grants', label: 'Grants', skills: [skill] }],
      flat: [skill],
      totalAvailable: 1,
      loading: false,
    };
    render(<SkillCatalogSection />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText(/The 1 capabilities Phil can run/)).toBeTruthy();
    expect(screen.getByText('List Open Grants')).toBeTruthy();
  });

  it('keeps the honest empty line when the loaded catalog has nothing for this plan', () => {
    catalog.current = { groups: [], flat: [], totalAvailable: 0, loading: false };
    render(<SkillCatalogSection />);
    expect(
      screen.getByText(/No capabilities are available for your current plan yet/),
    ).toBeTruthy();
  });
});
