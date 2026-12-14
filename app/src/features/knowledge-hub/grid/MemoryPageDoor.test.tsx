import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./MemoryCardPage', () => ({
  default: (props: { nonprofitId: string }) => (
    <div data-testid="mock-memory-card-page">{props.nonprofitId}</div>
  ),
}));

import { MemoryPageDoor, useMemoryCardGrid } from './MemoryPageDoor';

describe('MemoryPageDoor and useMemoryCardGrid', () => {
  it('enables the Memory card grid unconditionally for any resolved organization id', () => {
    expect(useMemoryCardGrid('np-42')).toBe(true);
    expect(useMemoryCardGrid('unclaimed-user-dashboard')).toBe(false);
    expect(useMemoryCardGrid('')).toBe(false);
    expect(useMemoryCardGrid(null)).toBe(false);
    expect(useMemoryCardGrid(undefined)).toBe(false);
  });

  it('mounts the lazy MemoryCardPage inside Suspense', async () => {
    render(<MemoryPageDoor nonprofitId="np-99" setActiveTab={vi.fn()} onAddFile={vi.fn()} />);
    expect(await screen.findByTestId('mock-memory-card-page')).toHaveTextContent('np-99');
  });
});
