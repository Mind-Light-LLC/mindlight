import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalReportStage } from './SidePortalReportStage';
import { DEFAULT_SIDE_PORTAL_DOC_STYLE } from './sidePortalDocStyle';

describe('SidePortalReportStage', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders style bar, live canvas, wave edit bar, and export actions', () => {
    const onCopyBrief = vi.fn();
    const onTurnIntoNote = vi.fn();

    render(
      <SidePortalReportStage
        orgName="San Lorenzo Family Help Center"
        title="Program Sheet"
        body="Households served: 412"
        style={DEFAULT_SIDE_PORTAL_DOC_STYLE}
        images={[]}
        citations={[]}
        isStreaming={false}
        stepLabel={null}
        statusNote={null}
        copiedBrief={false}
        copyError={null}
        onRedraft={vi.fn()}
        onApplyPhilEdit={vi.fn()}
        onChangeColor={vi.fn()}
        onChangeFont={vi.fn()}
        onUploadLogo={vi.fn()}
        onUploadImage={vi.fn()}
        onRemoveImage={vi.fn()}
        onMatchReportFile={vi.fn()}
        onBodyChange={vi.fn()}
        onCopyBrief={onCopyBrief}
        onTurnIntoNote={onTurnIntoNote}
      />,
    );

    expect(screen.getByTestId('side-portal-doc-style-bar')).toBeInTheDocument();
    expect(screen.getByTestId('side-portal-live-doc-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('side-portal-wave-edit-bar')).toBeInTheDocument();
    expect(screen.getByTestId('side-portal-export-pdf')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('side-portal-copy-brief'));
    expect(onCopyBrief).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('side-portal-turn-into-note'));
    expect(onTurnIntoNote).toHaveBeenCalledTimes(1);
  });
});
