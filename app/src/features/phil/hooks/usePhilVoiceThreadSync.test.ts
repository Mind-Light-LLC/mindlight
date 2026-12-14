// @vitest-environment jsdom
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilStateProvider, usePhilMessages } from '../contexts/PhilStateContext';
import { usePhilVoiceThreadSync } from './usePhilVoiceThreadSync';

function useVoiceThreadSyncHarness() {
  const sync = usePhilVoiceThreadSync();
  const messages = usePhilMessages();
  return { ...sync, messages };
}

const wrapper = ({ children }: { children: React.ReactNode }) =>
  React.createElement(PhilStateProvider, null, children);

describe('usePhilVoiceThreadSync', () => {
  it('appends final user utterances, streams assistant voice turns in place, and reconciles verified turn results', async () => {
    const { result } = renderHook(() => useVoiceThreadSyncHarness(), { wrapper });

    act(() => {
      result.current.onUserUtteranceFinal({
        utteranceId: 'utt-1',
        text: 'What grants close this month?',
      });
    });
    expect(result.current.messages).toEqual([
      { role: 'user', content: 'What grants close this month?' },
    ]);

    act(() => {
      result.current.onAssistantReplyStream({
        turnId: 'turn-1',
        text: 'Two grants ',
      });
      result.current.onAssistantReplyStream({
        turnId: 'turn-1',
        text: 'Two grants close this month.',
      });
    });
    expect(result.current.messages).toEqual([
      { role: 'user', content: 'What grants close this month?' },
      {
        role: 'assistant',
        content: 'Two grants close this month.',
        voiceTurnId: 'turn-1',
      },
    ]);

    await act(async () => {
      await result.current.onAssistantTurnResult({
        turnId: 'turn-1',
        payload: {
          message: {
            text: 'Two grants close this month: Hope Fund and Civic Arts.',
            blocks: [{ kind: 'prose', markdown: 'Verified summary' }],
            evidence: {
              verdict: {
                enforced: true,
                ok: true,
                reason: null,
                factualClaimCount: 2,
                citedClaimCount: 2,
                valueFidelity: {
                  enforced: true,
                  resolved: true,
                  ok: true,
                  divergentClaimKeys: [],
                },
              },
            },
          },
          artifacts: {
            draftAction: { kind: 'grant_submit', applicationId: 'app-9' },
            taskActions: [
              {
                v: 1,
                stepIndex: 0,
                actionKind: 'navigate',
                target: 'grants',
                risk: 'auto_safe',
                args: {},
              },
            ],
            cards: [{ id: 'card-1', kind: 'metric', title: 'Open grants' }],
            questions: [
              {
                header: 'Priority',
                question: 'Which application should we draft first?',
                options: [{ label: 'Hope Fund' }, { label: 'Civic Arts' }],
              },
            ],
          },
        },
      });
    });

    expect(result.current.messages).toHaveLength(2);
    expect(result.current.messages[1]).toMatchObject({
      role: 'assistant',
      assistantRunId: 'turn-1',
      voiceTurnId: 'turn-1',
      content: 'Two grants close this month: Hope Fund and Civic Arts.',
      draftAction: { kind: 'grant_submit', applicationId: 'app-9' },
      taskActions: [
        {
          v: 1,
          stepIndex: 0,
          actionKind: 'navigate',
          target: 'grants',
          risk: 'auto_safe',
          args: {},
        },
      ],
      cards: [{ id: 'card-1', kind: 'metric', title: 'Open grants' }],
      blocks: [{ kind: 'prose', markdown: 'Verified summary' }],
      clarifyQuestions: [
        {
          header: 'Priority',
          question: 'Which application should we draft first?',
          options: [{ label: 'Hope Fund' }, { label: 'Civic Arts' }],
        },
      ],
      evidenceVerdict: {
        enforced: true,
        ok: true,
        factualClaimCount: 2,
        citedClaimCount: 2,
      },
    });
  });

  it('preserves streamed text when verified result text is empty and upserts unstreamed results', async () => {
    const { result } = renderHook(() => useVoiceThreadSyncHarness(), { wrapper });

    await act(async () => {
      result.current.onAssistantReplyStream({
        turnId: 'turn-a',
        text: 'Streamed reply floor',
      });
      await result.current.onAssistantTurnResult({
        turnId: 'turn-a',
        payload: { message: { text: '' } },
      });
      await result.current.onAssistantTurnResult({
        turnId: 'turn-b',
        payload: { message: { text: 'Direct verified reply' } },
      });
    });

    expect(result.current.messages).toEqual([
      {
        role: 'assistant',
        assistantRunId: 'turn-a',
        content: 'Streamed reply floor',
        voiceTurnId: 'turn-a',
      },
      {
        role: 'assistant',
        assistantRunId: 'turn-b',
        content: 'Direct verified reply',
        voiceTurnId: 'turn-b',
      },
    ]);
  });

  it('commits resolved lamExecution and uiActions atomically alongside assistantRunId', async () => {
    const { result } = renderHook(() => useVoiceThreadSyncHarness(), { wrapper });

    await act(async () => {
      await result.current.onAssistantTurnResult(
        {
          turnId: 'turn-atomic',
          payload: {
            message: { text: 'Opening Grants.' },
            artifacts: {
              taskActions: [
                {
                  taskActionVersion: 1,
                  stepIndex: 0,
                  intent: 'Open Grants',
                  actionKind: 'navigate',
                  target: 'grants',
                  args: {},
                  risk: 'read_only',
                },
              ],
            },
          },
        },
        async () => ({
          lamExecution: {
            v: 2,
            dryRun: false,
            mode: 'auto_safe_only',
            startedAt: '2026-12-01T00:00:00Z',
            finishedAt: '2026-12-01T00:00:01Z',
            steps: [
              {
                stepIndex: 0,
                actionKind: 'navigate',
                target: 'grants',
                status: 'ok',
              },
            ],
          },
        }),
      );
    });

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.messages[0]).toMatchObject({
      role: 'assistant',
      assistantRunId: 'turn-atomic',
      voiceTurnId: 'turn-atomic',
      lamExecution: {
        mode: 'auto_safe_only',
        steps: [
          expect.objectContaining({ actionKind: 'navigate', target: 'grants', status: 'ok' }),
        ],
      },
    });
  });
});
