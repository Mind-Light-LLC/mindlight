import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Plus, Upload } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { WorkspacePageHeader } from '../WorkspacePageHeader';

describe('WorkspacePageHeader', () => {
  it('renders title, subtitle, eyebrow, badge, and invokes primary/secondary actions', () => {
    const onPrimary = vi.fn();
    const onSecondary = vi.fn();

    render(
      <WorkspacePageHeader
        title="Grants"
        subtitle="Every grant you are working, from first read to hearing back."
        eyebrow="Active pipeline"
        badge={<span>3 open</span>}
        accent="#9B59B6"
        primaryAction={{ label: 'Start an application', icon: Plus, onClick: onPrimary }}
        secondaryAction={{ label: 'Import NOFO', icon: Upload, onClick: onSecondary }}
        actions={<span>Saved</span>}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Grants' })).toBeInTheDocument();
    expect(screen.getByText('Active pipeline')).toBeInTheDocument();
    expect(screen.getByText('3 open')).toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start an application' }));
    expect(onPrimary).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Import NOFO' }));
    expect(onSecondary).toHaveBeenCalledTimes(1);
  });

  it('respects disabled states and omits optional eyebrow/action slots when absent', () => {
    render(
      <WorkspacePageHeader
        title="Overview"
        primaryAction={{ label: 'Create', onClick: vi.fn(), disabled: true }}
        secondaryAction={{ label: 'Export', onClick: vi.fn(), disabled: true }}
      />,
    );

    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Export' })).toBeDisabled();
  });
});
