import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SidePortalLauncherView } from './SidePortalLauncherView';

describe('SidePortalLauncherView', () => {
  it('renders editable outbound document doors, workspace file button, and confirmed-empty state', () => {
    const onCreateOutboundDoc = vi.fn();
    const onOpenFiles = vi.fn();
    const onNavigateUrl = vi.fn();
    render(
      <SidePortalLauncherView
        artifacts={[]}
        onNavigateUrl={onNavigateUrl}
        onOpenRunLog={vi.fn()}
        onOpenFiles={onOpenFiles}
        onCreateOutboundDoc={onCreateOutboundDoc}
        onSelectArtifact={vi.fn()}
      />,
    );

    expect(screen.getByText(/Confirmed empty:/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Phil Run & Verification Log/i })).toBeNull();

    fireEvent.click(screen.getByTestId('side-portal-doc-report'));
    expect(onCreateOutboundDoc).toHaveBeenCalledWith('report');

    fireEvent.click(screen.getByTestId('side-portal-doc-meeting_minutes'));
    expect(onCreateOutboundDoc).toHaveBeenCalledWith('meeting_minutes');

    fireEvent.click(screen.getByTestId('side-portal-doc-giving_details'));
    expect(onCreateOutboundDoc).toHaveBeenCalledWith('giving_details');

    fireEvent.click(screen.getByTestId('side-portal-doc-summary_doc'));
    expect(onCreateOutboundDoc).toHaveBeenCalledWith('summary_doc');

    fireEvent.click(screen.getByTestId('side-portal-open-files'));
    expect(onOpenFiles).toHaveBeenCalledTimes(1);

    const omni = screen.getByLabelText(/search artifacts, documents, or enter a url/i);
    fireEvent.change(omni, { target: { value: 'grants.gov' } });
    fireEvent.submit(omni.closest('form')!);
    expect(onNavigateUrl).toHaveBeenCalledWith('https://grants.gov/');
  });

  it('filters previous artifacts when typing a search phrase', () => {
    const onSelectArtifact = vi.fn();
    render(
      <SidePortalLauncherView
        artifacts={[
          {
            id: 'a-1',
            conversationId: 'c-1',
            conversationTitle: 'Grants Thread',
            title: 'CDC NIOSH Agricultural Grant',
            subtitle: 'Grants',
            domainLabel: 'Grants',
            accentHex: '#7e22ce',
            timestamp: null,
            citations: [],
          },
          {
            id: 'a-2',
            conversationId: 'c-1',
            conversationTitle: 'Goals Thread',
            title: 'Q1 Revenue Goal',
            subtitle: 'Goal',
            domainLabel: 'Goal',
            accentHex: '#15803d',
            timestamp: null,
            citations: [],
          },
        ]}
        onNavigateUrl={vi.fn()}
        onOpenRunLog={vi.fn()}
        onSelectArtifact={onSelectArtifact}
      />,
    );

    const input = screen.getByLabelText(/search artifacts, documents, or enter a url/i);
    fireEvent.change(input, { target: { value: 'NIOSH' } });
    expect(screen.getByText('CDC NIOSH Agricultural Grant')).toBeInTheDocument();
    expect(screen.queryByText('Q1 Revenue Goal')).toBeNull();
  });
});
