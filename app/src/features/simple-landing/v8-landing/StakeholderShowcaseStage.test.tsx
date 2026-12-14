import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StakeholderShowcaseStage } from './StakeholderShowcaseStage';

describe('StakeholderShowcaseStage', () => {
  it('mounts non-default stakeholder showcase stage with catalog rooms and cards', () => {
    render(<StakeholderShowcaseStage role="corporate" />);
    expect(screen.getByTestId('stakeholder-stage-corporate')).toBeInTheDocument();
  });
});
