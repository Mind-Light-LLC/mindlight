import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import type { PhilWorkBuilderDefinition } from '../types';

vi.mock('@api', () => ({ assistantActions: { execute: vi.fn() } }));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));
vi.mock('../../contexts/WorkspacePhilSignalsContext', () => ({
  useWorkspacePhilSignals: () => ({ bumpTabSignal: vi.fn() }),
}));
vi.mock('../../runtime/philUiActionBus', () => ({ dispatchDashboardTabNavigation: vi.fn() }));
vi.mock('../hooks/usePhilWorkBuilder', () => ({
  usePhilWorkBuilder: () => ({
    values: {},
    activeSectionId: 'basics',
    setActiveSectionId: vi.fn(),
    submitState: 'idle',
    setSubmitState: vi.fn(),
    error: null,
    setError: vi.fn(),
    suggestions: [],
    missingRequiredFieldIds: [],
    updateValue: vi.fn(),
    acceptSuggestion: vi.fn(),
    extractFromSource: vi.fn(),
    buildActionPayload: () => ({}),
  }),
}));
vi.mock('./WorkBuilderHeader', () => ({
  WorkBuilderHeader: ({ onClose }: { onClose: () => void }) => (
    <button type="button" onClick={onClose}>
      Close builder
    </button>
  ),
}));
vi.mock('./WorkBuilderSectionNav', () => ({ WorkBuilderSectionNav: () => null }));
vi.mock('./WorkBuilderSectionPanel', () => ({
  WorkBuilderSectionPanel: () => <input aria-label="Program name" />,
}));
vi.mock('./WorkBuilderExtractionReview', () => ({ WorkBuilderExtractionReview: () => null }));
vi.mock('./WorkBuilderWritePreview', () => ({ WorkBuilderWritePreview: () => null }));
vi.mock('./WorkBuilderFooterActions', () => ({
  WorkBuilderFooterActions: ({
    onCancel,
    onSubmit,
  }: {
    onCancel: () => void;
    onSubmit: () => void;
  }) => (
    <div>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      <button type="button" onClick={onSubmit}>
        Create program
      </button>
    </div>
  ),
}));

import { assistantActions } from '@api';
import { trackEvent } from '@lib/monitoring';
import { dispatchDashboardTabNavigation } from '../../runtime/philUiActionBus';
import { PhilWorkBuilderModal } from './PhilWorkBuilderModal';

/** Phil's work builder on the Modal contract (D1.1c). */

const definition = {
  kind: 'program',
  objectType: 'program',
  title: 'New program',
  assistantAction: 'program-create',
  assistantAuditKey: 'program_create',
  modeKey: 'programs',
  sections: [{ id: 'basics', title: 'Basics', fields: [] }],
} as unknown as PhilWorkBuilderDefinition;

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(onClose = vi.fn()) {
  const utils = render(
    <PhilWorkBuilderModal
      definition={definition}
      nonprofitId="org-1"
      conversationId={null}
      userId={null}
      userEmail={null}
      userName={null}
      allowSubmit
      onClose={onClose}
    />,
  );
  return { ...utils, onClose };
}

describe('PhilWorkBuilderModal contract', () => {
  it('is a labelled modal dialog portalled to the body on the modal rung, focused on its first control', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'New program' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(screen.getByRole('button', { name: 'Close builder' })).toHaveFocus();
  });

  it('closes on Escape', () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the dialog', () => {
    renderModal();
    const items = focusableWithin(screen.getByRole('dialog'));
    const first = items[0];
    const last = items[items.length - 1];
    expect(items.length).toBeGreaterThan(1);
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('returns focus to the opener on close', async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Build a program
          </button>
          {open ? (
            <PhilWorkBuilderModal
              definition={definition}
              nonprofitId="org-1"
              conversationId={null}
              userId={null}
              userEmail={null}
              userName={null}
              allowSubmit
              onClose={() => setOpen(false)}
            />
          ) : null}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Build a program' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it('routes program-create submission to programs:directory and tracks creation', async () => {
    vi.clearAllMocks();
    vi.mocked(assistantActions.execute).mockResolvedValueOnce({
      success: true,
      message: 'Program created',
      data: { program: { id: 'a8b273cd-eef9-4091-a1b2-c3d4e5f6a7b8' } },
    });
    const { onClose } = renderModal();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create program' }));
    });
    expect(trackEvent).toHaveBeenCalledWith('program_workspace_created', {
      nonprofit_id: 'org-1',
      program_id: 'a8b273cd-eef9-4091-a1b2-c3d4e5f6a7b8',
      pathway: 'phil_work_builder_immediate',
    });
    expect(dispatchDashboardTabNavigation).toHaveBeenCalledWith(
      'programs:directory',
      'Open Programs',
    );
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
