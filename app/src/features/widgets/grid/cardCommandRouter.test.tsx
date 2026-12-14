import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  evaluateChannelCommandGovernance,
  parseWorkspaceChannelUtterance,
  resolveCardByQuery,
} from './cardCommandRouter';
import { cardSize as s, defineCard } from './cardSizes';
import { cardViewerForRole } from './cardVisibility';
import { dispatchPhilCardCommand, usePhilCardCommands } from './usePhilCardCommands';

const cashCard = defineCard({
  key: 'runway',
  title: 'Cash on hand',
  page: 'finances',
  group: 'money-totals',
  size: { min: s(1, 1), max: s(2, 2) },
});

const donorCard = defineCard({
  key: 'giving',
  title: 'Donor giving',
  page: 'donors',
  group: 'donor-detail',
  size: { min: s(1, 1), max: s(2, 2) },
});

describe('cardCommandRouter for Voice, SMS/Apple Messages, and Siri', () => {
  it('parses open, capture, run_task, create_card, approve_staged, and read_summary utterances', () => {
    expect(parseWorkspaceChannelUtterance('Open cash on hand', 'finances')).toEqual({
      kind: 'open_card',
      targetQuery: 'cash on hand',
      page: 'finances',
    });
    expect(parseWorkspaceChannelUtterance('Add $500 check to donor giving card', 'donors')).toEqual(
      {
        kind: 'capture_card',
        detailText: '$500 check',
        targetQuery: 'donor giving',
        page: 'donors',
      },
    );
    expect(parseWorkspaceChannelUtterance('Run weekly donor thank-you task', 'donors')).toEqual({
      kind: 'run_task',
      taskQuery: 'weekly donor thank-you',
      page: 'donors',
    });
    expect(parseWorkspaceChannelUtterance('Create a grant deadlines card', 'grants')).toEqual({
      kind: 'create_card',
      prompt: 'grant deadlines',
      page: 'grants',
    });
    expect(parseWorkspaceChannelUtterance('APPROVE #42')).toEqual({
      kind: 'approve_staged',
      approvalRef: '42',
    });
    expect(parseWorkspaceChannelUtterance('What is our cash runway?', 'finances')).toEqual({
      kind: 'read_summary',
      targetQuery: 'What is our cash runway?',
      page: 'finances',
    });
  });

  it('resolves cards by exact key or partial title', () => {
    expect(resolveCardByQuery('runway', [cashCard, donorCard])).toBe(cashCard);
    expect(resolveCardByQuery('cash on hand', [cashCard, donorCard])).toBe(cashCard);
    expect(resolveCardByQuery('donor', [cashCard, donorCard])).toBe(donorCard);
  });

  it('allows authorized reads immediately, requires confirmation for voice/SMS writes, and blocks read-only seats', () => {
    const ed = cardViewerForRole('executive_director');
    const volunteer = cardViewerForRole('volunteer');
    const auditor = { ...cardViewerForRole('auditor'), isAuditor: true };

    const readOk = evaluateChannelCommandGovernance({
      command: { kind: 'read_summary', targetQuery: 'cash on hand' },
      channel: 'sms',
      viewer: ed,
      targetCard: cashCard,
    });
    expect(readOk.allowed).toBe(true);
    expect(readOk.requiresConfirmation).toBe(false);

    const readDenied = evaluateChannelCommandGovernance({
      command: { kind: 'open_card', targetQuery: 'donor giving' },
      channel: 'voice',
      viewer: volunteer,
      targetCard: donorCard,
    });
    expect(readDenied.allowed).toBe(false);

    const smsRun = evaluateChannelCommandGovernance({
      command: { kind: 'run_task', taskQuery: 'weekly donor thank-you' },
      channel: 'apple_messages',
      viewer: ed,
    });
    expect(smsRun.allowed).toBe(true);
    expect(smsRun.requiresConfirmation).toBe(true);
    expect(smsRun.confirmationPrompt).toContain('APPROVE');

    const auditorWrite = evaluateChannelCommandGovernance({
      command: { kind: 'run_task', taskQuery: 'weekly donor thank-you' },
      channel: 'voice',
      viewer: auditor,
    });
    expect(auditorWrite.allowed).toBe(false);
  });
});

describe('usePhilCardCommands open, capture, and confirmed run_task', () => {
  it('handles open, capture, and refuses unconfirmed run_task commands', () => {
    const onOpenCard = vi.fn();
    const onCaptureCard = vi.fn();
    const onRunTask = vi.fn();
    const onAnnounce = vi.fn();

    renderHook(() =>
      usePhilCardCommands({
        page: 'finances',
        arranging: false,
        canDraft: true,
        onExitArranging: vi.fn(),
        onStartDraft: vi.fn(),
        onOpenCard,
        onCaptureCard,
        onRunTask,
        resolveCardTitle: (k) => k,
        onAnnounce,
      }),
    );

    act(() => {
      dispatchPhilCardCommand({ action: 'open', page: 'finances', cardKey: 'runway' });
      dispatchPhilCardCommand({
        action: 'capture',
        page: 'finances',
        cardKey: 'funds',
        detailText: 'Starting balance $250,000',
      });
      dispatchPhilCardCommand({
        action: 'run_task',
        page: 'finances',
        taskKey: 'task.123',
        confirmed: false,
      });
      dispatchPhilCardCommand({
        action: 'run_task',
        page: 'finances',
        taskKey: 'task.123',
        confirmed: true,
      });
    });

    expect(onOpenCard).toHaveBeenCalledWith('runway');
    expect(onCaptureCard).toHaveBeenCalledWith('funds', 'Starting balance $250,000');
    expect(onRunTask).toHaveBeenCalledTimes(1);
    expect(onRunTask).toHaveBeenCalledWith('task.123');
    expect(onAnnounce).toHaveBeenCalledWith('Confirm before running task.123.');
  });
});
