import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShareWorkspaceMenu } from './ShareWorkspaceMenu';
import { FIXTURE_LOADED } from './storeSharing.fixtures';

describe('ShareWorkspaceMenu', () => {
  afterEach(cleanup);

  it('opens menu, lists shareable options, picks an option, and closes on Escape restoring focus', () => {
    const onPick = vi.fn();
    render(
      <ShareWorkspaceMenu
        options={FIXTURE_LOADED.shareable}
        disabled={false}
        disabledReason={null}
        onPick={onPick}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Share a workspace' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('menu', { name: 'Choose a workspace to share' })).toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Case Notes Review' }));
    expect(onPick).toHaveBeenCalledWith('ws-case-notes');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('shows disabled reason and does not open when disabled', () => {
    const onPick = vi.fn();
    render(
      <ShareWorkspaceMenu
        options={FIXTURE_LOADED.shareable}
        disabled
        disabledReason='Turn off "never list publicly" to share a workspace.'
        onPick={onPick}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Share a workspace' });
    expect(trigger).toHaveAttribute('aria-disabled', 'true');
    expect(trigger).toHaveAttribute(
      'title',
      'Turn off "never list publicly" to share a workspace.',
    );
    expect(
      screen.getByText('Turn off "never list publicly" to share a workspace.'),
    ).toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
