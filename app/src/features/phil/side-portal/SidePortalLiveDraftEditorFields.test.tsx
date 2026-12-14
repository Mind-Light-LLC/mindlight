import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalLiveDraftEditorFields } from './SidePortalLiveDraftEditorFields';

describe('SidePortalLiveDraftEditorFields', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders editable To, Subject, Body, and verified citations for stewardship_note', () => {
    const onToChange = vi.fn();
    const onSubjectChange = vi.fn();
    const onBodyChange = vi.fn();

    render(
      <SidePortalLiveDraftEditorFields
        mode="stewardship_note"
        to="elena@moralesfamily.org"
        subject="Thank you"
        body="Dear Elena, thank you."
        isStreaming={false}
        recipients={[]}
        citations={['Gift #101 ($2,500)']}
        onToChange={onToChange}
        onSubjectChange={onSubjectChange}
        onBodyChange={onBodyChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('To'), { target: { value: 'next@moralesfamily.org' } });
    fireEvent.change(screen.getByLabelText('Subject'), { target: { value: 'Updated subject' } });
    fireEvent.change(screen.getByLabelText('Body'), { target: { value: 'Updated body' } });

    expect(onToChange).toHaveBeenCalledWith('next@moralesfamily.org');
    expect(onSubjectChange).toHaveBeenCalledWith('Updated subject');
    expect(onBodyChange).toHaveBeenCalledWith('Updated body');
    expect(screen.getByTestId('side-portal-citations-strip')).toHaveTextContent(
      'Gift #101 ($2,500)',
    );
  });

  it('renders recipient preview badges and +N more overflow for segment_mailer', () => {
    render(
      <SidePortalLiveDraftEditorFields
        mode="segment_mailer"
        to=""
        subject="Spring Appeal"
        body="Hello friends."
        isStreaming={false}
        audienceLabel="Major Donors"
        recipients={[
          { name: 'Donor 1', email: 'd1@org.test' },
          { name: 'Donor 2', email: 'd2@org.test' },
          { name: 'Donor 3', email: 'd3@org.test' },
          { name: 'Donor 4', email: 'd4@org.test' },
          { name: 'Donor 5', email: 'd5@org.test' },
        ]}
        citations={[]}
        onToChange={vi.fn()}
        onSubjectChange={vi.fn()}
        onBodyChange={vi.fn()}
      />,
    );

    expect(screen.getByText('Recipients (5)')).toBeInTheDocument();
    expect(screen.getByText('Major Donors')).toBeInTheDocument();
    expect(screen.getByText('+1 more')).toBeInTheDocument();
  });

  it('honors custom cross-domain bodyLabel when provided', () => {
    render(
      <SidePortalLiveDraftEditorFields
        mode="donor_brief"
        to=""
        subject="Q3 Cash Memo"
        body="Operating reserve verified."
        bodyLabel="Treasurer Memo"
        isStreaming={false}
        recipients={[]}
        citations={['Ledger #4']}
        onToChange={vi.fn()}
        onSubjectChange={vi.fn()}
        onBodyChange={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('Treasurer Memo')).toHaveValue('Operating reserve verified.');
  });
});
