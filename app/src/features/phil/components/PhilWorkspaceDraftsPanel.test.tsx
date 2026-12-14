import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { dispatchPhilOpenDraftPanel } from './PhilGrantDecisionCard';
import { PhilWorkspaceDraftsPanel } from './PhilWorkspaceDraftsPanel';

describe('PhilWorkspaceDraftsPanel', () => {
  it('opens when dispatchPhilOpenDraftPanel is fired and tracks user edits in LOI tab', () => {
    render(<PhilWorkspaceDraftsPanel orgName="Pacific Harbor Community Trust" />);
    expect(screen.queryByTestId('phil-drafts-panel')).toBeNull();

    act(() => {
      dispatchPhilOpenDraftPanel({
        kind: 'loi',
        card: {
          kind: 'grant_opportunity',
          title: 'Weingart Foundation',
          data: { program: 'Unrestricted Operating Support' },
        },
      });
    });

    expect(screen.getByTestId('phil-drafts-panel')).toBeTruthy();
    expect(screen.getByTestId('phil-draft-body-loi')).toBeTruthy();

    const para1 = screen.getByTestId('phil-draft-para-p1') as HTMLTextAreaElement;
    fireEvent.change(para1, { target: { value: 'Updated opening request paragraph.' } });

    expect(screen.getByTestId('phil-draft-edited-badge-p1').textContent).toBe('Edited by you');
    expect(screen.getByTestId('phil-draft-kept-edit-note').textContent).toContain(
      'I kept your edit while I wrote the rest, and changed nothing you touched.',
    );
  });

  it('unlocks Application submission once the open section is confirmed', () => {
    render(<PhilWorkspaceDraftsPanel initialOpen initialTab="application" />);
    const submitBtn = screen.getByTestId('phil-draft-app-submit') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('phil-draft-app-ask-priya'));
    expect(submitBtn.disabled).toBe(false);
  });

  it('gates Email sending on Approver sign-off', () => {
    render(<PhilWorkspaceDraftsPanel initialOpen initialTab="approval" />);
    const sendBtn = screen.getByTestId('phil-draft-send-email') as HTMLButtonElement;
    expect(sendBtn.disabled).toBe(true);
    expect(screen.getByTestId('phil-draft-approval-state').textContent).toBe('Waiting on Marcus');

    fireEvent.click(screen.getByTestId('phil-draft-record-approval'));
    expect(screen.getByTestId('phil-draft-approval-state').textContent).toBe('Approved');
    expect(sendBtn.disabled).toBe(false);

    fireEvent.click(sendBtn);
    expect(screen.getByTestId('phil-draft-approval-state').textContent).toBe('Sent');
  });

  it('gates Data mapping sync until all Review rows are resolved', () => {
    render(<PhilWorkspaceDraftsPanel initialOpen initialTab="mapping" />);
    const confirmBtn = screen.getByTestId('phil-draft-mapping-confirm') as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);
    expect(screen.getByTestId('phil-draft-map-status-m3').textContent).toContain('Review');

    fireEvent.click(screen.getByTestId('phil-draft-map-select-m3'));
    fireEvent.click(screen.getByText('Starting hourly wage'));

    expect(screen.getByTestId('phil-draft-map-status-m3').textContent).toBe('You chose');
    expect(confirmBtn.disabled).toBe(false);
  });
});
