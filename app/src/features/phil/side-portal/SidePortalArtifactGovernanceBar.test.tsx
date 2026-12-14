import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalArtifactGovernanceBar } from './SidePortalArtifactGovernanceBar';
import { SIDE_PORTAL_CARD_COMMAND_EVENT } from './sidePortalTypes';

describe('SidePortalArtifactGovernanceBar', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders verified citation seal, advances lifecycle pills, saves checkpoints, and pins as live card', () => {
    const onResealWithPhil = vi.fn();
    const onSelectLifecycle = vi.fn();
    const onSaveCheckpoint = vi.fn();
    const commandEvents: Array<Record<string, unknown>> = [];
    const listener = (e: Event) => {
      commandEvents.push((e as CustomEvent<Record<string, unknown>>).detail);
    };
    window.addEventListener(SIDE_PORTAL_CARD_COMMAND_EVENT, listener);

    render(
      <SidePortalArtifactGovernanceBar
        draftTitle="Q3 Cash Memo"
        subject="Restricted Funds Balance"
        citationSeal="verified"
        versionNumber={2}
        lifecycleState="draft"
        isStreaming={false}
        onResealWithPhil={onResealWithPhil}
        onSelectLifecycle={onSelectLifecycle}
        onSaveCheckpoint={onSaveCheckpoint}
      />,
    );

    expect(screen.getByTestId('side-portal-citation-seal')).toHaveTextContent(
      'Citations verified (v2)',
    );
    expect(screen.queryByTestId('side-portal-reseal-btn')).toBeNull();

    fireEvent.click(screen.getByTestId('side-portal-lifecycle-in_review'));
    expect(onSelectLifecycle).toHaveBeenCalledWith('in_review');

    fireEvent.click(screen.getByTestId('side-portal-save-checkpoint'));
    expect(onSaveCheckpoint).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('side-portal-pin-live-card'));
    expect(commandEvents).toEqual([
      {
        action: 'create',
        title: 'Q3 Cash Memo',
        prompt: 'Track Q3 Cash Memo: Restricted Funds Balance',
      },
    ]);
    expect(screen.getByTestId('side-portal-pin-card-status')).toHaveTextContent(
      'Pinned to workspace card grid',
    );

    window.removeEventListener(SIDE_PORTAL_CARD_COMMAND_EVENT, listener);
  });

  it('surfaces Edited after citation warning and 1-click Re-seal with Phil button when edited', () => {
    const onResealWithPhil = vi.fn();

    render(
      <SidePortalArtifactGovernanceBar
        draftTitle="CDC Grant Section"
        subject="CDC Safety Narrative"
        citationSeal="edited_after_citation"
        versionNumber={1}
        lifecycleState="in_review"
        isStreaming={false}
        onResealWithPhil={onResealWithPhil}
        onSelectLifecycle={vi.fn()}
        onSaveCheckpoint={vi.fn()}
      />,
    );

    expect(screen.getByTestId('side-portal-citation-seal')).toHaveTextContent(
      'Edited after citation - re-verify figures',
    );
    fireEvent.click(screen.getByTestId('side-portal-reseal-btn'));
    expect(onResealWithPhil).toHaveBeenCalledTimes(1);
  });
});
