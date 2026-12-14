import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePresence } from 'framer-motion';

import { WorkspaceTabTransition } from './WorkspaceTabTransition';

/**
 * Registers with the nearest presence and never reports done: what a moved
 * LiquidTabs `layoutId` pill did once its exit was relegated to a stale stack
 * member (Reporting segments switched, then Spending or Funds clicked).
 */
function NeverSafeToRemove() {
  usePresence();
  return null;
}

describe('WorkspaceTabTransition', () => {
  it('renders the active tab content', () => {
    render(
      <WorkspaceTabTransition tabKey="overview">
        <div>Overview content</div>
      </WorkspaceTabTransition>,
    );
    expect(screen.getByText('Overview content')).toBeTruthy();
  });

  it('swaps content when the tab key changes', async () => {
    const { rerender } = render(
      <WorkspaceTabTransition tabKey="overview">
        <div>Overview content</div>
      </WorkspaceTabTransition>,
    );
    rerender(
      <WorkspaceTabTransition tabKey="spending">
        <div>Spending content</div>
      </WorkspaceTabTransition>,
    );
    // mode="wait": the old tab exit-animates before the new one mounts.
    expect(await screen.findByText('Spending content')).toBeTruthy();
  });

  it('mounts the next tab even when a body element never finishes its own exit', async () => {
    const { rerender } = render(
      <WorkspaceTabTransition tabKey="reports">
        <div>Reports content</div>
        <NeverSafeToRemove />
      </WorkspaceTabTransition>,
    );
    rerender(
      <WorkspaceTabTransition tabKey="funds">
        <div>Funds content</div>
      </WorkspaceTabTransition>,
    );
    expect(await screen.findByText('Funds content', {}, { timeout: 2000 })).toBeTruthy();
    expect(screen.queryByText('Reports content')).toBeNull();
  });

  it('stretches as a flex-column child when fill is set', () => {
    render(
      <WorkspaceTabTransition tabKey="chat" fill rise={false}>
        <div>Chat surface</div>
      </WorkspaceTabTransition>,
    );
    const wrapper = screen.getByText('Chat surface').parentElement as HTMLElement;
    expect(wrapper.style.flexGrow).toBe('1');
    expect(wrapper.style.minHeight).toBe('0');
  });

  it('keeps auto-height layout by default (no fill styles)', () => {
    render(
      <WorkspaceTabTransition tabKey="overview">
        <div>Overview content</div>
      </WorkspaceTabTransition>,
    );
    const wrapper = screen.getByText('Overview content').parentElement as HTMLElement;
    expect(wrapper.style.flex).toBe('');
  });
});
