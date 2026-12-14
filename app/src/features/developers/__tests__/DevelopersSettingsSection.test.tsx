import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DevelopersSettingsSection } from '../DevelopersSettingsSection';

const flag = vi.hoisted(() => ({ on: false, calls: [] as Array<[string, string | undefined]> }));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, nonprofitId: string | undefined) => {
    flag.calls.push([key, nonprofitId]);
    return flag.on;
  },
}));
vi.mock('../DevelopersPanel', () => ({
  DevelopersPanel: ({ nonprofitId }: { nonprofitId: string }) => (
    <div data-testid="developers-panel">{nonprofitId}</div>
  ),
}));

describe('DevelopersSettingsSection', () => {
  it('renders nothing while api.developer_portal is off', () => {
    flag.on = false;
    const { container } = render(<DevelopersSettingsSection nonprofitId="org-1" />);
    expect(container).toBeEmptyDOMElement();
    expect(flag.calls).toContainEqual(['api.developer_portal', 'org-1']);
  });

  it('renders the panel when the flag is on for the org', () => {
    flag.on = true;
    render(<DevelopersSettingsSection nonprofitId="org-1" />);
    expect(screen.getByRole('heading', { name: 'Developers' })).toBeInTheDocument();
    expect(screen.getByTestId('developers-panel')).toHaveTextContent('org-1');
  });

  it('renders nothing without an organization', () => {
    flag.on = true;
    const { container } = render(<DevelopersSettingsSection nonprofitId={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});
