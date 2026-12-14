import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLES } from './learnMoreContent';
import { WorkspaceRoles } from './WorkspaceRoles';

vi.mock('framer-motion', async () => {
  const actual = await vi.importActual<typeof import('framer-motion')>('framer-motion');
  return { ...actual, useReducedMotion: () => true };
});

afterEach(cleanup);

describe('WorkspaceRoles', () => {
  it('opens on the Executive Director tab with one selected tab per role', () => {
    render(<WorkspaceRoles />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(ROLES.length);
    expect(screen.getByRole('tab', { name: ROLES[0].name })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(tabs.filter((t) => t.getAttribute('aria-selected') === 'true')).toHaveLength(1);
    expect(screen.getByTestId('learn-more-role-panel')).toHaveTextContent(ROLES[0].opensOn);
  });

  it('switches the panel when another role is clicked', () => {
    render(<WorkspaceRoles />);
    const target = ROLES[1];
    fireEvent.click(screen.getByRole('tab', { name: target.name }));
    expect(screen.getByRole('tab', { name: target.name })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('learn-more-role-panel')).toHaveTextContent(target.opensOn);
  });

  it('moves between roles with the arrow, Home and End keys', () => {
    render(<WorkspaceRoles />);
    const first = screen.getByRole('tab', { name: ROLES[0].name });
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: ROLES[1].name })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    fireEvent.keyDown(screen.getByRole('tab', { name: ROLES[1].name }), { key: 'End' });
    const last = ROLES[ROLES.length - 1];
    expect(screen.getByRole('tab', { name: last.name })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(screen.getByRole('tab', { name: last.name }), { key: 'Home' });
    expect(screen.getByRole('tab', { name: ROLES[0].name })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});
