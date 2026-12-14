import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DiscoveryMapWorkspaceView } from './DiscoveryMapWorkspaceView';

describe('DiscoveryMapWorkspaceView', () => {
  it('renders null while the workspace surface is retired', () => {
    const { container } = render(<DiscoveryMapWorkspaceView routeTabId="discovery-map:live-map" />);
    expect(container.firstChild).toBeNull();
  });
});
