import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('@features/phil', () => ({
  DASHBOARD_TAB_ACCENTS: { programs: '#059669' },
}));

import { ProgramDraftPreview } from './ProgramDraftPreview';
import { PROGRAM_DRAFT_CONTRACT, type ProgramDraftPayload } from './programDraftContract';

function draft(overrides: Partial<ProgramDraftPayload> = {}): ProgramDraftPayload {
  return { ...PROGRAM_DRAFT_CONTRACT.empty(), name: 'Community Food Pantry', ...overrides };
}

describe('ProgramDraftPreview', () => {
  it('renders the real ProgramCard from a draft with a preview label', () => {
    render(<ProgramDraftPreview draft={draft()} />);
    expect(screen.getByText('Community Food Pantry')).toBeInTheDocument();
    expect(screen.getByLabelText('Program card preview')).toBeInTheDocument();
  });

  it('is inert: no management controls and pointer events disabled', () => {
    render(<ProgramDraftPreview draft={draft()} />);
    const wrapper = screen.getByTestId('program-draft-preview');
    expect(wrapper.style.pointerEvents).toBe('none');
    // canManage=false, so no edit / pause / delete controls render.
    expect(screen.queryByRole('button', { name: /edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
  });

  it('updates when the draft props change', () => {
    const { rerender } = render(<ProgramDraftPreview draft={draft({ name: 'First' })} />);
    expect(screen.getByText('First')).toBeInTheDocument();
    rerender(<ProgramDraftPreview draft={draft({ name: 'Second' })} />);
    expect(screen.getByText('Second')).toBeInTheDocument();
    expect(screen.queryByText('First')).not.toBeInTheDocument();
  });
});
