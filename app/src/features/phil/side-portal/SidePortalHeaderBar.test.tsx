import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalHeaderBar } from './SidePortalHeaderBar';
import type { SidePortalTab } from './sidePortalTypes';

const sampleTabs: readonly SidePortalTab[] = [
  { id: 'launcher', kind: 'launcher', label: 'Portal' },
  { id: 'run_log', kind: 'run_log', label: 'Run Log' },
  { id: 'draft-1', kind: 'live_draft', label: 'Elena Note', liveDraftId: '1' },
  { id: 'artifact:art-1', kind: 'artifact', label: 'Grants', artifactId: 'art-1' },
];

describe('SidePortalHeaderBar', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders accessible tablist for Portal, Run Log, drafts, and artifacts, closes dynamic tabs, and triggers width and close controls', () => {
    const onSelectTab = vi.fn();
    const onCloseExtraTab = vi.fn();
    const onToggleWide = vi.fn();
    const onCollapseOrClose = vi.fn();

    render(
      <SidePortalHeaderBar
        allTabs={sampleTabs}
        activeTabId="draft-1"
        wide={false}
        onSelectTab={onSelectTab}
        onCloseExtraTab={onCloseExtraTab}
        onToggleWide={onToggleWide}
        onCollapseOrClose={onCollapseOrClose}
      />,
    );

    expect(screen.getByRole('tablist', { name: 'Side Portal tabs' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Browser' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Elena Note' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Run Log' }));
    expect(onSelectTab).toHaveBeenCalledWith('run_log');

    fireEvent.click(screen.getByTestId('side-portal-close-tab-draft-1'));
    expect(onCloseExtraTab).toHaveBeenCalledWith('draft-1');

    fireEvent.click(screen.getByTestId('side-portal-close-tab-artifact:art-1'));
    expect(onCloseExtraTab).toHaveBeenCalledWith('artifact:art-1');

    fireEvent.click(screen.getByTestId('side-portal-width-toggle'));
    expect(onToggleWide).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('side-portal-close'));
    expect(onCollapseOrClose).toHaveBeenCalledTimes(1);
  });
});
