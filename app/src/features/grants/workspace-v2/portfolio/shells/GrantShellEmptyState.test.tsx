import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FolderOpen } from 'lucide-react';
import GrantShellEmptyState from './GrantShellEmptyState';

describe('GrantShellEmptyState', () => {
  it('renders the title as a heading and the description', () => {
    render(
      <GrantShellEmptyState
        icon={FolderOpen}
        title="Sources and Documents"
        description="Your source documents will live here."
      />,
    );
    expect(screen.getByRole('heading', { name: 'Sources and Documents' })).toBeInTheDocument();
    expect(screen.getByText('Your source documents will live here.')).toBeInTheDocument();
  });

  it('renders without an icon and fabricates no data', () => {
    render(<GrantShellEmptyState title="Audit" description="A record will appear here." />);
    expect(screen.getByRole('heading', { name: 'Audit' })).toBeInTheDocument();
    // Honest empty state: no counts, rows, or numbers invented.
    expect(screen.queryByText(/\d/)).toBeNull();
  });
});
