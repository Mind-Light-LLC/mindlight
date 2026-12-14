import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhoneQuestionnaireWorkItem } from '@api';
import { PhoneQuestionnaireWorkItemList } from './PhoneQuestionnaireWorkItemList';

function makeItems(count: number): PhoneQuestionnaireWorkItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `wi-${idx + 1}`,
    title: `Dispatch #${idx + 1}`,
    status: idx === 0 ? 'pending_approval' : 'executed',
    resolution_note: idx === 0 ? '9 recipients staged' : 'Sent 9 of 9',
    created_at: '2026-12-07T15:00:00Z',
  }));
}

describe('PhoneQuestionnaireWorkItemList', () => {
  it('renders loading and empty surface states honestly', () => {
    const { rerender } = render(
      <PhoneQuestionnaireWorkItemList
        loading={true}
        workItems={[]}
        canApprove={true}
        approvingId={null}
        onApprove={vi.fn()}
      />,
    );
    expect(screen.getByLabelText(/Loading staged phone questionnaires/i)).toBeTruthy();

    rerender(
      <PhoneQuestionnaireWorkItemList
        loading={false}
        workItems={[]}
        canApprove={true}
        approvingId={null}
        onApprove={vi.fn()}
      />,
    );
    expect(screen.getByText(/No phone questionnaire dispatches staged yet/i)).toBeTruthy();
  });

  it('triggers approval for pending items and shows hidden count + Auditing door above preview cap', () => {
    const onApprove = vi.fn();
    render(
      <PhoneQuestionnaireWorkItemList
        loading={false}
        workItems={makeItems(6)}
        canApprove={true}
        approvingId={null}
        onApprove={onApprove}
      />,
    );

    expect(screen.getByText('Dispatch #1')).toBeTruthy();
    expect(screen.getByText('Dispatch #4')).toBeTruthy();
    expect(screen.queryByText('Dispatch #5')).toBeNull();
    expect(screen.getByText('+2 older staged dispatches')).toBeTruthy();
    expect(screen.getByRole('link', { name: /View all in Auditing/i }).getAttribute('href')).toBe(
      '/dashboard?tab=auditing',
    );

    fireEvent.click(screen.getByRole('button', { name: /Approve & Send Q1/i }));
    expect(onApprove).toHaveBeenCalledWith('wi-1');
  });
});
