import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceDrawerShell } from '../WorkspaceDrawerShell';

describe('WorkspaceDrawerShell', () => {
  it('renders on the GlassSheet contract (DR-008) and closes via close button or Escape', () => {
    const onClose = vi.fn();

    render(
      <WorkspaceDrawerShell
        open={true}
        onClose={onClose}
        title="Application details"
        subtitle="Review cited answers before approval"
        eyebrow="Grant review"
        accent="#9B59B6"
        headerActions={<span>Draft</span>}
        footer={<button type="button">Approve submission</button>}
      >
        <p>Section 1 draft content</p>
      </WorkspaceDrawerShell>,
    );

    expect(screen.getByRole('dialog', { name: 'Application details' })).toBeInTheDocument();
    expect(screen.getByText('Grant review')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText('Section 1 draft content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve submission' })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('workspace-drawer-shell-close'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
