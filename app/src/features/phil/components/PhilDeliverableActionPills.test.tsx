import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhilDeliverableActionPills } from './PhilDeliverableActionPills';
import type { PhilBrowserDeliverableAction } from './philInlineBrowserTypes';

const SAMPLE_ACTIONS: PhilBrowserDeliverableAction[] = [
  {
    id: 'save-grant',
    kind: 'save_to_grants',
    label: 'Save to Grants',
    completedLabel: 'Saved',
  },
  {
    id: 'open-loi',
    kind: 'open_loi_draft',
    label: 'Open LOI draft',
  },
];

describe('PhilDeliverableActionPills', () => {
  it('renders nothing when actions list is empty', () => {
    const { container } = render(<PhilDeliverableActionPills actions={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('triggers onTrigger and marks action completed', async () => {
    const onTrigger = vi.fn().mockResolvedValue(undefined);
    render(<PhilDeliverableActionPills actions={SAMPLE_ACTIONS} onTrigger={onTrigger} />);

    const saveBtn = screen.getByTestId('phil-deliverable-pill-save-grant');
    expect(saveBtn.textContent).toContain('Save to Grants');
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(onTrigger).toHaveBeenCalledWith(SAMPLE_ACTIONS[0]);
      expect(saveBtn.textContent).toContain('Saved');
    });
  });

  it('shows Try again when onTrigger rejects', async () => {
    const onTrigger = vi.fn().mockRejectedValue(new Error('network'));
    render(<PhilDeliverableActionPills actions={SAMPLE_ACTIONS} onTrigger={onTrigger} />);

    const saveBtn = screen.getByTestId('phil-deliverable-pill-save-grant');
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(saveBtn.textContent).toContain('Try again');
    });
  });
});
