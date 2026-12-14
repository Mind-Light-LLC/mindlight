import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalDocStyleBar } from './SidePortalDocStyleBar';
import { DEFAULT_SIDE_PORTAL_DOC_STYLE, SIDE_PORTAL_BRAND_SWATCHES } from './sidePortalDocStyle';

describe('SidePortalDocStyleBar', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('triggers Re-draft and brand color changes on a single-line toolbar', () => {
    const onRedraft = vi.fn();
    const onChangeColor = vi.fn();

    render(
      <SidePortalDocStyleBar
        style={DEFAULT_SIDE_PORTAL_DOC_STYLE}
        isStreaming={false}
        onRedraft={onRedraft}
        onChangeColor={onChangeColor}
        onChangeFont={vi.fn()}
        onUploadImage={vi.fn()}
        onMatchReportFile={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('side-portal-redraft-btn'));
    expect(onRedraft).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: `Set brand color ${SIDE_PORTAL_BRAND_SWATCHES[2]}` }),
    );
    expect(onChangeColor).toHaveBeenCalledWith(SIDE_PORTAL_BRAND_SWATCHES[2]);
  });
});
