import { describe, expect, it } from 'vitest';
import type { PhilMessage } from '../../types';
import { buildTacticalHistory, TACTICAL_HISTORY_MAX_MESSAGES } from './buildTacticalHistory';

const msg = (overrides: Partial<PhilMessage>): PhilMessage =>
  ({ role: 'assistant', content: 'hi', ...overrides }) as PhilMessage;

describe('buildTacticalHistory', () => {
  it('keeps typed assistant messages that carry text (cards are context too)', () => {
    const history = buildTacticalHistory([
      msg({ role: 'user', content: 'draft a campaign' }),
      msg({ content: 'I cannot draft a campaign yet.', type: 'campaign_card' }),
      msg({ role: 'user', content: 'can you help me draft one' }),
    ]);
    expect(history).toEqual([
      { role: 'user', content: 'draft a campaign' },
      { role: 'assistant', content: 'I cannot draft a campaign yet.' },
      { role: 'user', content: 'can you help me draft one' },
    ]);
  });

  it('drops streaming placeholders and payload-only rows (no text)', () => {
    const history = buildTacticalHistory([
      msg({ role: 'user', content: 'hello' }),
      msg({ content: '' }),
      msg({ content: '   ', type: 'intake_form' }),
    ]);
    expect(history).toEqual([{ role: 'user', content: 'hello' }]);
  });

  it('preserves attachment filenames and workspaceFileId markers in prior turn history', () => {
    const history = buildTacticalHistory([
      msg({
        role: 'user',
        content: 'What are the officer term limits?',
        attachment: { name: 'APCC_Bylaws.docx', workspaceFileId: 'wf-99' },
      }),
      msg({ content: 'Officers serve two-year terms.' }),
      msg({
        role: 'user',
        content: '',
        attachment: { name: 'Q3_Board_Packet.pdf' },
      }),
      msg({
        role: 'user',
        content: 'Stage updates from that packet.',
        workspaceFileId: 'wf-105',
      }),
    ]);

    expect(history).toEqual([
      {
        role: 'user',
        content:
          'What are the officer term limits?\n[Attached file: APCC_Bylaws.docx (workspaceFileId: wf-99)]',
      },
      { role: 'assistant', content: 'Officers serve two-year terms.' },
      { role: 'user', content: '[Attached file: Q3_Board_Packet.pdf]' },
      {
        role: 'user',
        content: 'Stage updates from that packet.\n[Attached file (workspaceFileId: wf-105)]',
      },
    ]);
  });

  it('bounds to the most recent messages', () => {
    const many = Array.from({ length: 30 }, (_, i) => msg({ role: 'user', content: `m${i}` }));
    const history = buildTacticalHistory(many);
    expect(history).toHaveLength(TACTICAL_HISTORY_MAX_MESSAGES);
    expect(history[0].content).toBe(`m${30 - TACTICAL_HISTORY_MAX_MESSAGES}`);
    expect(history.at(-1)?.content).toBe('m29');
  });
});
