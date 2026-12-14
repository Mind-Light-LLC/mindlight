import React, { Suspense } from 'react';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmbeddedActualWorkspace } from './EmbeddedActualWorkspace';

vi.mock('@features/dashboard', () => ({
  V8SceneRail: () => <nav aria-label="Workspace rail" />,
}));

describe('EmbeddedActualWorkspace', () => {
  it('renders the embedded community center workspace without duplicating h1', async () => {
    const { container } = render(
      <Suspense fallback={null}>
        <EmbeddedActualWorkspace
          activeIdx={0}
          demoBeat={0}
          demoPlaying={false}
          approvedKeys={new Set()}
          customPromptsByTab={{}}
          philReplyOpen={false}
          onSelectRoomIdx={vi.fn()}
          onTakeOver={vi.fn()}
          onApproveCard={vi.fn()}
          onBuildCustomCard={vi.fn()}
          onTogglePhilReply={vi.fn()}
        />
      </Suspense>,
    );
    expect(container).toBeTruthy();
    await waitFor(
      () => {
        const homeHeading = container.querySelector('[role="heading"][aria-level="2"]');
        expect(homeHeading?.textContent).toBe('Home');
      },
      { timeout: 10_000 },
    );
    expect(container.querySelectorAll('h1')).toHaveLength(0);
  });
});
