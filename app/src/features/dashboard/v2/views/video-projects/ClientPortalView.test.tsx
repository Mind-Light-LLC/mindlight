import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import ClientPortalView from './VideoProjectsView';

describe('ClientPortalView', () => {
  it('renders the Video Projects header', () => {
    render(<ClientPortalView nonprofit={{ id: 'np-1', name: 'Mind Light', slug: 'mind-light' }} />);

    expect(screen.getByText('Video Projects')).toBeInTheDocument();
  });

  it('renders the primary tabs', () => {
    render(<ClientPortalView nonprofit={{ id: 'np-1', name: 'Mind Light', slug: 'mind-light' }} />);

    expect(screen.getByText('Production')).toBeInTheDocument();
    expect(screen.getByText('Deliverables')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();
  });
});
