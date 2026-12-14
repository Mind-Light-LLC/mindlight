import { describe, expect, it } from 'vitest';
import type { NeedsYouItem } from '@lib/needsYou';
import { buildPhilOpener, openerMemoryFromRuntime } from './philOpener';

const AFTERNOON = new Date(2026, 11, 1, 14, 0, 0);
const NO_MEMORY = { lastThreadTitle: null, typicalTask: null };

function approval(id: string, title: string, routedToViewer: boolean): NeedsYouItem {
  return {
    id,
    source: 'approval',
    title,
    subtitle: null,
    targetTab: 'grants',
    sortKey: 1,
    routedToViewer,
  };
}

describe('buildPhilOpener', () => {
  it('names the viewer approval first, then offers to open it', () => {
    const text = buildPhilOpener({
      firstName: 'Dishant',
      now: AFTERNOON,
      pending: [approval('a', 'Approve Ralph M. Parsons Foundation LOI packet ($100,000)', true)],
      pendingTotal: 1,
      memory: NO_MEMORY,
    });
    expect(text).toBe(
      'Good afternoon, Dishant. Approve Ralph M. Parsons Foundation LOI packet ($100,000) is waiting on your approval. Want me to open it?',
    );
  });

  it('says honestly when everything pending is the team, and picks up the last thread', () => {
    const text = buildPhilOpener({
      firstName: 'Dishant',
      now: AFTERNOON,
      pending: [
        approval('a', 'Send tax receipt to Sophia Ramirez ($5,000)', false),
        approval('b', 'Approve Parsons LOI packet', false),
      ],
      pendingTotal: 2,
      memory: { lastThreadTitle: 'Q4 board report', typicalTask: null },
    });
    expect(text).toContain('Nothing needs your sign-off right now.');
    expect(text).toContain('The team has two items open, starting with Send tax receipt');
    expect(text).toContain(
      'Last time we were working on "Q4 board report". Want to pick that back up?',
    );
    expect(text).not.toContain('waiting on your approval');
  });

  it('counts the items it does not name, including ones past the cap', () => {
    const text = buildPhilOpener({
      firstName: null,
      now: AFTERNOON,
      pending: [approval('a', 'First', true), approval('b', 'Second', true)],
      pendingTotal: 4,
      memory: NO_MEMORY,
    });
    expect(text).toContain(
      'Good afternoon. First is waiting on your approval. Three more are waiting after that.',
    );
  });

  it('falls back to a recorded typical task, then to a plain question', () => {
    expect(
      buildPhilOpener({
        firstName: 'Ana',
        now: AFTERNOON,
        pending: [],
        pendingTotal: 0,
        memory: { lastThreadTitle: null, typicalTask: 'donor thank-you notes' },
      }),
    ).toBe(
      'Good afternoon, Ana. Want to get going on donor thank-you notes, or is something else on your mind?',
    );
    expect(
      buildPhilOpener({
        firstName: 'Ana',
        now: AFTERNOON,
        pending: [],
        pendingTotal: 0,
        memory: NO_MEMORY,
      }),
    ).toBe('Good afternoon, Ana. What would you like to work on?');
  });
});

describe('openerMemoryFromRuntime', () => {
  it('reads the last thread title and first typical task', () => {
    expect(
      openerMemoryFromRuntime({
        conversation: { session_title: '  Hewlett interim report  ' },
        memberContext: { typical_tasks: ['', 'grant reports'] },
      }),
    ).toEqual({ lastThreadTitle: 'Hewlett interim report', typicalTask: 'grant reports' });
  });

  it('ignores placeholder titles and malformed payloads', () => {
    expect(openerMemoryFromRuntime({ conversation: { session_title: 'New chat' } })).toEqual(
      NO_MEMORY,
    );
    expect(openerMemoryFromRuntime(null)).toEqual(NO_MEMORY);
    expect(openerMemoryFromRuntime({ memberContext: { typical_tasks: 'not a list' } })).toEqual(
      NO_MEMORY,
    );
  });
});
