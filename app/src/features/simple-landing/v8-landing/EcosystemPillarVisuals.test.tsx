import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  CommunityGravityVisual,
  DataOwnershipVisual,
  RoleConnectionGraphVisual,
} from './EcosystemPillarVisuals';

describe('EcosystemPillarVisuals', () => {
  it('renders bespoke SVG visuals for data ownership, role connection graph, and community gravity', () => {
    expect(render(<DataOwnershipVisual />).container.querySelector('svg')).not.toBeNull();
    expect(render(<RoleConnectionGraphVisual />).container.querySelector('svg')).not.toBeNull();
    expect(render(<CommunityGravityVisual />).container.querySelector('svg')).not.toBeNull();
  });
});
