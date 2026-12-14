import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { HeroEdgeTabs, WorkspaceCta } from './HeroEdgeTabs';

function Where(): JSX.Element {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

describe('HeroEdgeTabs', () => {
  it('renders only the workspace door tab and omits the retired Giving Map tab', () => {
    const onOpen = vi.fn();
    render(<HeroEdgeTabs onOpen={onOpen} />);
    expect(screen.queryByRole('button', { name: 'Open the Giving Map' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to your workspace' }));
    expect(onOpen).toHaveBeenCalledWith('workspace');
  });
});

describe('WorkspaceCta', () => {
  it('is a link to sign-in, so cmd-click and middle-click still work', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <WorkspaceCta />
        <Where />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', {
      name: 'Sign in to your workspace',
    });
    expect(link).toHaveAttribute('href', '/login');
    fireEvent.click(link);
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });
});
