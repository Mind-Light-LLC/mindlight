import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import CampaignBlueprintPreviewPage from './CampaignBlueprintPreviewPage';

describe('CampaignBlueprintPreviewPage', () => {
  it('mounts the Campaigns studio preview with the right-side Blueprint sheet', () => {
    render(<CampaignBlueprintPreviewPage />);
    expect(screen.getByTestId('campaign-blueprint-preview')).toBeInTheDocument();
    expect(screen.getByTestId('campaign-intent-gate')).toBeInTheDocument();
  });
});
