import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DemoApprovalProvider, useDemoApproval } from './communityCenterCardFactory';

const Probe = () => {
  const ctx = useDemoApproval();
  return <button onClick={() => ctx.requestApproval('Save')}>{ctx.approvedIds.size}</button>;
};

describe('communityCenterCardFactory', () => {
  it('provides demo approval state via DemoApprovalProvider', () => {
    const requestApproval = vi.fn();
    render(
      <DemoApprovalProvider value={{ approvedIds: new Set(['a']), requestApproval }}>
        <Probe />
      </DemoApprovalProvider>,
    );
    screen.getByRole('button', { name: '1' }).click();
    expect(requestApproval).toHaveBeenCalledWith('Save');
  });
});
