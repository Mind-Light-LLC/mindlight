// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { PHIL_UI_ACTION_EVENT } from '../../runtime/philUiActionBus';
import { extractVoiceTurnResult } from '../../hooks/philVoiceTurnResult';
import {
  executeVoiceTurnChoreography,
  voiceTurnNeedsSheetReview,
} from './philVoiceScreenChoreography';

describe('philVoiceScreenChoreography', () => {
  it('detects when a voice turn requires the Phil sheet for human review', () => {
    expect(
      voiceTurnNeedsSheetReview(
        extractVoiceTurnResult({
          message: { text: 'Opening Financials.' },
          artifacts: {
            taskActions: [
              {
                taskActionVersion: 1,
                stepIndex: 0,
                intent: 'Open Financials',
                actionKind: 'navigate',
                target: 'financials',
                args: {},
                risk: 'read_only',
              },
            ],
          },
        }),
      ),
    ).toBe(false);

    expect(
      voiceTurnNeedsSheetReview(
        extractVoiceTurnResult({
          message: { text: 'Staged grant submission.' },
          artifacts: { draftAction: { kind: 'grant_submit', applicationId: 'app-1' } },
        }),
      ),
    ).toBe(true);

    expect(
      voiceTurnNeedsSheetReview(
        extractVoiceTurnResult({
          message: { text: 'Which grant?' },
          artifacts: {
            questions: [{ header: 'Grant', question: 'Pick one', options: [{ label: 'Hope' }] }],
          },
        }),
      ),
    ).toBe(true);

    expect(
      voiceTurnNeedsSheetReview(
        extractVoiceTurnResult({
          message: { text: 'Here is the proposal.' },
          artifacts: { cards: [{ id: 'c-1', kind: 'form', title: 'Proposal' }] },
        }),
      ),
    ).toBe(true);

    expect(
      voiceTurnNeedsSheetReview(
        extractVoiceTurnResult({
          message: {
            text: 'Card block.',
            blocks: [{ kind: 'card', card: { id: 'c-2', kind: 'summary', title: 'Summary' } }],
          },
        }),
      ),
    ).toBe(true);
  });

  it('executes auto_safe_only navigation and open_modal steps plus safe UI launchers', async () => {
    const events: unknown[] = [];
    const onUiAction = (e: Event) => events.push((e as CustomEvent<unknown>).detail);
    window.addEventListener(PHIL_UI_ACTION_EVENT, onUiAction);

    try {
      const payload = {
        message: { text: 'Opening your grant record and event creator.' },
        artifacts: {
          taskActions: [
            {
              taskActionVersion: 1,
              stepIndex: 0,
              intent: 'Open Hewlett grant',
              actionKind: 'navigate',
              target: 'grants:4f1c2a90-8b3e-4d21-9c77-1a5e6b0d2f88',
              args: {},
              risk: 'read_only',
            },
            {
              taskActionVersion: 1,
              stepIndex: 1,
              intent: 'Open program builder',
              actionKind: 'open_modal',
              target: 'program_work_builder',
              args: { prefill: { name: 'Arts Lab' } },
              risk: 'draft',
            },
          ],
        },
        uiActions: [
          {
            type: 'open_team_invite',
            label: 'Invite treasurer',
            prefill: { role: 'treasurer' },
          },
        ],
      };

      const outcome = await executeVoiceTurnChoreography({
        turnId: 'turn-choreo-1',
        payload,
        extracted: extractVoiceTurnResult(payload),
        nonprofitId: 'np-1',
        conversationId: '11111111-1111-4111-8111-111111111111',
      });

      expect(outcome.needsSheetReview).toBe(false);
      expect(outcome.didNavigate).toBe(true);
      expect(outcome.lamExecution?.mode).toBe('auto_safe_only');
      expect(outcome.lamExecution?.steps).toEqual([
        expect.objectContaining({
          actionKind: 'navigate',
          target: 'grants:4f1c2a90-8b3e-4d21-9c77-1a5e6b0d2f88',
          status: 'ok',
        }),
        expect.objectContaining({
          actionKind: 'open_modal',
          target: 'program_work_builder',
          status: 'ok',
        }),
      ]);
      expect(outcome.uiActions).toHaveLength(1);
      expect(events).toHaveLength(3);
    } finally {
      window.removeEventListener(PHIL_UI_ACTION_EVENT, onUiAction);
    }
  });
});
