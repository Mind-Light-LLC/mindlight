import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { PhilMessage } from '../types';
import type { PhilWorkBuilderLaunch } from '../workBuilder/types';
import { PhilCardHost } from './PhilCardHost';

const structuredActionsSpy = vi.fn();

vi.mock('./PhilMessageStructuredActions', () => ({
  PhilMessageStructuredActions: (props: Record<string, unknown>) => {
    structuredActionsSpy(props);
    return React.createElement('div', { 'data-testid': 'mock-structured-actions' });
  },
}));

const baseHostProps = {
  nonprofitId: 'np-1',
  conversationId: 'conv-1',
  userId: 'user-1',
  userEmail: 'director@org.org',
  userName: 'Director',
  allowSubmit: true,
};

describe('PhilCardHost', () => {
  it('returns null when the message carries zero inline cards', () => {
    const plainMsg: PhilMessage = { role: 'assistant', content: 'Plain answer only.' };
    const { container } = render(<PhilCardHost {...baseHostProps} msg={plainMsg} />);
    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('phil-card-host')).toBeNull();
  });

  it('returns null for user messages even with a staged draftAction', () => {
    const userMsg: PhilMessage = {
      role: 'user',
      content: 'Submit this',
      draftAction: { kind: 'grant_submit', applicationId: 'app-1' },
    };
    const { container } = render(<PhilCardHost {...baseHostProps} msg={userMsg} />);
    expect(container.firstChild).toBeNull();
  });

  it('mounts the structured actions wrapper with data-phil-card-kinds for vault_login', () => {
    structuredActionsSpy.mockClear();
    const vaultMsg: PhilMessage = {
      role: 'assistant',
      content: 'Sign in using the card below.',
      draftAction: {
        kind: 'platform_vault_login',
        providerKey: 'signupgenius',
        providerName: 'SignUpGenius',
        domain: 'signupgenius.com',
      },
    };
    render(<PhilCardHost {...baseHostProps} msg={vaultMsg} />);
    const host = screen.getByTestId('phil-card-host');
    expect(host.getAttribute('data-phil-card-kinds')).toBe('vault_login');
    expect(host.className).toBe('');
    expect(screen.getByTestId('mock-structured-actions')).toBeInTheDocument();
    expect(structuredActionsSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        msg: vaultMsg,
        nonprofitId: 'np-1',
        allowSubmit: true,
      }),
    );
  });

  it('annotates data-phil-card-kinds accurately for board_package, program_checklist, and multiple cards', () => {
    const boardMsg: PhilMessage = {
      role: 'assistant',
      content: 'Board package ready.',
      draftAction: {
        kind: 'board_package_prepare',
        month: { key: '2026-09', label: 'September 2026' },
      },
    };
    const { rerender } = render(<PhilCardHost {...baseHostProps} msg={boardMsg} />);
    expect(screen.getByTestId('phil-card-host').getAttribute('data-phil-card-kinds')).toBe(
      'board_package',
    );

    const checklistMsg: PhilMessage = {
      role: 'assistant',
      content: 'Two programs staged.',
      draftAction: {
        kind: 'program_intake',
        payload: { name: 'Program A' },
        additionalDrafts: [{ payload: { name: 'Program B' } }],
      },
    };
    rerender(<PhilCardHost {...baseHostProps} msg={checklistMsg} />);
    expect(screen.getByTestId('phil-card-host').getAttribute('data-phil-card-kinds')).toBe(
      'program_checklist',
    );

    const multiMsg: PhilMessage = {
      role: 'assistant',
      content:
        'Connect: https://mindlight.studio/dashboard?vaultConnect=signupgenius&domain=signupgenius.com&name=SignUpGenius.',
      workBuilder: { kind: 'program', title: 'Builder' } as unknown as PhilWorkBuilderLaunch,
    };
    rerender(<PhilCardHost {...baseHostProps} msg={multiMsg} />);
    expect(screen.getByTestId('phil-card-host').getAttribute('data-phil-card-kinds')).toBe(
      'work_builder,vault_login',
    );
  });
});
