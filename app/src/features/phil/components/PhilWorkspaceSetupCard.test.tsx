import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhilWorkspaceSetupCard, type SetupToolItem } from './PhilWorkspaceSetupCard';

const tools: SetupToolItem[] = [
  { slug: 'quickbooks', name: 'QuickBooks', access: 'shared_via_org' },
  { slug: 'givebutter', name: 'Givebutter', access: 'needs_connect' },
  { slug: 'sharepoint', name: 'SharePoint', family: 'microsoft', access: 'needs_connect' },
];

describe('PhilWorkspaceSetupCard', () => {
  it('shows ready count and respects excluded tools', () => {
    render(
      <PhilWorkspaceSetupCard
        orgProfileReady
        programsReady={false}
        tools={tools}
        excludedTools={['no_microsoft']}
      />,
    );
    expect(screen.getByTestId('phil-setup-ready-count').textContent).toBe('2/4');
    expect(screen.queryByTestId('phil-setup-tool-sharepoint')).toBeNull();
    expect(screen.getByText('Shared via Org')).toBeTruthy();
  });

  it('fires connect and preview callbacks', () => {
    const onConnect = vi.fn();
    const onPreviewCsv = vi.fn();
    render(
      <PhilWorkspaceSetupCard
        orgProfileReady
        programsReady
        tools={tools}
        onConnect={onConnect}
        onPreviewCsv={onPreviewCsv}
      />,
    );
    fireEvent.click(screen.getByTestId('phil-setup-connect-givebutter'));
    fireEvent.click(screen.getByTestId('phil-setup-preview-csv'));
    expect(onConnect).toHaveBeenCalledWith('givebutter');
    expect(onPreviewCsv).toHaveBeenCalled();
  });
});
