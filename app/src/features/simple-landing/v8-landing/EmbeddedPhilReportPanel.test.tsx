import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HOME_ROOM_SPEC } from './communityCenterHomeFinances';
import { EmbeddedPhilReportPanel } from './EmbeddedPhilReportPanel';

describe('EmbeddedPhilReportPanel', () => {
  it('renders the Phil chat question, cited answer, and side report generator', () => {
    const onExport = vi.fn();
    render(
      <EmbeddedPhilReportPanel
        stakeholderRole="staff"
        room={HOME_ROOM_SPEC}
        prompt="Draft our Q4 Board Finance Report."
        answer="Reconciled Mechanics Bank and QuickBooks balances."
        citations={['QuickBooks · Live', 'Form 990 · FY25']}
        reportExported={false}
        quickReplies={[]}
        activePrompt=""
        onSelectQuickReply={vi.fn()}
        onExportReport={onExport}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText('Draft our Q4 Board Finance Report.')).toBeInTheDocument();
    expect(screen.getByText('Q4 Board Finance & Impact Report')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Export Board Packet PDF' }));
    expect(onExport).toHaveBeenCalledTimes(1);
  });
});
