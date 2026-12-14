import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GivingSavedPage from './GivingSavedPage';
import type { SavedOrgRow } from '../types';

const savedRow = {
  id: 's-1',
  nonprofit_id: 'np-1',
  nonprofits: { name: 'River Cleanup Fund', logo_url: null },
} as unknown as SavedOrgRow;

describe('GivingSavedPage', () => {
  it('renders the reused saved organizations content', () => {
    render(<GivingSavedPage savedOrgs={[savedRow]} savedLoading={false} />);
    expect(screen.getByRole('heading', { name: 'Saved' })).toBeInTheDocument();
    expect(screen.getByText('River Cleanup Fund')).toBeInTheDocument();
  });

  it('renders the existing empty state when nothing is saved', () => {
    render(<GivingSavedPage savedOrgs={[]} savedLoading={false} />);
    expect(screen.getByText('No saved organizations')).toBeInTheDocument();
  });
});
