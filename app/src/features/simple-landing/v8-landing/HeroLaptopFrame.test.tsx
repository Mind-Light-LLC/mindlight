import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HeroLaptopFrame } from './HeroLaptopFrame';

vi.mock('./EmbeddedActualWorkspace', () => ({
  EmbeddedActualWorkspace: ({
    stakeholderRole,
    activeIdx,
  }: {
    stakeholderRole?: string;
    activeIdx: number;
  }) => <div data-testid="laptop-workspace" data-role={stakeholderRole} data-room={activeIdx} />,
}));

describe('HeroLaptopFrame', () => {
  it('passes stakeholder role and synced room index into EmbeddedActualWorkspace', async () => {
    render(<HeroLaptopFrame roleKey="board" syncedRoomIdx={2} reducedMotion />);
    await act(async () => {
      await vi.dynamicImportSettled();
    });
    const el = screen.getByTestId('laptop-workspace');
    expect(el).toHaveAttribute('data-role', 'board');
    expect(el).toHaveAttribute('data-room', '2');
  });
});
