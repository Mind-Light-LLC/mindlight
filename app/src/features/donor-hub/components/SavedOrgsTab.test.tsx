import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { SavedOrgRow } from '../types';
import SavedOrgsTab from './SavedOrgsTab';

const savedRow = (overrides: Partial<SavedOrgRow> = {}): SavedOrgRow =>
  ({
    id: 'save-1',
    profile_id: 'user-1',
    nonprofit_id: 'np-1',
    saved_at: '2026-06-01T00:00:00Z',
    nonprofits: { name: 'River Cleanup Collective', logo_url: 'https://cdn.example/logo.png' },
    ...overrides,
  }) as SavedOrgRow;

describe('SavedOrgsTab', () => {
  let openSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
  });

  afterEach(() => {
    openSpy.mockRestore();
  });

  it('renders saved rows with the org name and logo alt text', () => {
    render(<SavedOrgsTab savedOrgs={[savedRow()]} savedLoading={false} />);
    expect(screen.getByText('River Cleanup Collective')).toBeInTheDocument();
    const logo = screen.getByAltText('River Cleanup Collective logo');
    expect(logo.getAttribute('src')).toBe('https://cdn.example/logo.png');
  });

  it('falls back to an initial letter when the logo url is missing', () => {
    render(
      <SavedOrgsTab
        savedOrgs={[savedRow({ nonprofits: { name: 'River Cleanup Collective', logo_url: null } })]}
        savedLoading={false}
      />,
    );
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('R')).toBeInTheDocument();
  });

  it('uses a neutral label and initial when the join is missing', () => {
    render(<SavedOrgsTab savedOrgs={[savedRow({ nonprofits: null })]} savedLoading={false} />);
    expect(screen.getByText('Organization')).toBeInTheDocument();
    expect(screen.getByText('O')).toBeInTheDocument();
  });

  it('opens the org map profile in a new tab on click', () => {
    render(<SavedOrgsTab savedOrgs={[savedRow()]} savedLoading={false} />);

    fireEvent.click(screen.getByRole('button', { name: /river cleanup collective/i }));
    expect(openSpy).toHaveBeenCalledWith('/map?profile=np-1', '_blank');
  });

  it('renders the honest glass empty state on zero rows', () => {
    render(<SavedOrgsTab savedOrgs={[]} savedLoading={false} />);
    expect(screen.getByText('No saved organizations')).toBeInTheDocument();
    expect(
      screen.getByText('Explore the map and save organizations to find them here.'),
    ).toBeInTheDocument();
  });

  it('renders a quiet loading line while the saved query loads', () => {
    render(<SavedOrgsTab savedOrgs={[]} savedLoading />);
    expect(screen.getByText(/Loading saved organizations/)).toBeInTheDocument();
  });
});
