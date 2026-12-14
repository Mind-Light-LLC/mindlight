import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WORKSPACE_DATA_CHANGED_EVENT } from './workspaceRealtimeEvents';
import { useWorkspaceInvalidate } from './useWorkspaceInvalidate';

const Harness = ({
  tables,
  callback,
  nonprofitId,
}: {
  tables: string[];
  callback: () => void;
  nonprofitId?: string;
}) => {
  useWorkspaceInvalidate(tables, callback, nonprofitId);
  return null;
};

const fire = (detail: { nonprofitId: string; tables: string[]; changes?: unknown[] }) => {
  window.dispatchEvent(
    new CustomEvent(WORKSPACE_DATA_CHANGED_EVENT, {
      detail: { changes: [], ...detail },
    }),
  );
};

describe('useWorkspaceInvalidate', () => {
  it('invokes the callback when any watched table is in the event', () => {
    const cb = vi.fn();
    render(<Harness tables={['nonprofit_team', 'nonprofit_invitations']} callback={cb} />);

    fire({ nonprofitId: 'np-1', tables: ['nonprofit_team'] });
    expect(cb).toHaveBeenCalledTimes(1);

    fire({ nonprofitId: 'np-1', tables: ['donations'] });
    expect(cb).toHaveBeenCalledTimes(1); // not watched

    fire({ nonprofitId: 'np-1', tables: ['nonprofit_invitations', 'nonprofit_events'] });
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it('filters by nonprofitId when provided', () => {
    const cb = vi.fn();
    render(<Harness tables={['nonprofit_team']} callback={cb} nonprofitId="np-1" />);

    fire({ nonprofitId: 'np-2', tables: ['nonprofit_team'] });
    expect(cb).not.toHaveBeenCalled();

    fire({ nonprofitId: 'np-1', tables: ['nonprofit_team'] });
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('cleans up the listener on unmount', () => {
    const cb = vi.fn();
    const { unmount } = render(<Harness tables={['nonprofit_team']} callback={cb} />);
    fire({ nonprofitId: 'np-1', tables: ['nonprofit_team'] });
    expect(cb).toHaveBeenCalledTimes(1);
    unmount();
    fire({ nonprofitId: 'np-1', tables: ['nonprofit_team'] });
    expect(cb).toHaveBeenCalledTimes(1);
  });
});
