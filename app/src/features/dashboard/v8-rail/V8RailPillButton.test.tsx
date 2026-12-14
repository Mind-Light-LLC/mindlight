import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Layers } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { V8RailPillButton } from './V8RailPillButton';

describe('V8RailPillButton', () => {
  it('renders stakeholder mode pill and invokes onActivate on click', () => {
    const onActivate = vi.fn();
    render(
      <V8RailPillButton
        pill={{ id: 'fiduciary', label: 'Fiduciary', icon: Layers }}
        stakeholderMode={true}
        evening={false}
        collapsed={false}
        rootTab="fiduciary"
        targetTab="fiduciary"
        selectedCustomId={null}
        customList={[]}
        identityMod={null}
        badge={2}
        label="Fiduciary"
        drag={
          {
            draggable: false,
            onDragStart: vi.fn(),
            onDragOver: vi.fn(),
            onDrop: vi.fn(),
            onDragEnd: vi.fn(),
            onPointerEnter: vi.fn(),
            onKeyDown: vi.fn(),
          } as unknown as Parameters<typeof V8RailPillButton>[0]['drag']
        }
        consumeDragClick={() => false}
        onWarm={vi.fn()}
        onOpenContext={vi.fn()}
        onActivate={onActivate}
      />,
    );

    const btn = screen.getByTestId('grid-nav-fiduciary');
    expect(btn).toHaveAttribute('aria-current', 'page');
    fireEvent.click(btn);
    expect(onActivate).toHaveBeenCalledWith('fiduciary', 'Fiduciary', false);
  });
});
