import { describe, expect, it } from 'vitest';

import type { RunwayFace } from './cards/page/runwayFace';
import type { WaitingFace } from './cards/page/waitingFace';
import { buildFinancePhilSentence, type PhilSentencePart } from './philSentence';

const runway = (over: Partial<RunwayFace> = {}): RunwayFace => ({
  state: 'ready',
  figure: null,
  line: '',
  note: null,
  detail: null,
  missing: null,
  series: [],
  axis: [],
  accounts: [],
  band: null,
  flag: null,
  todo: null,
  asOf: null,
  ...over,
});
const months = (value: number): RunwayFace => runway({ figure: { value, unit: 'months' } });
const waiting = (count: number | null, state: WaitingFace['state'] = 'ready'): WaitingFace => ({
  state,
  count,
  segments: [],
  line: '',
  note: null,
});
const say = (parts: PhilSentencePart[] | null): string | null =>
  parts ? parts.map((part) => part.text).join('') : null;

describe('buildFinancePhilSentence', () => {
  it('says how long the money lasts and how much is waiting, with the numbers strong', () => {
    const parts = buildFinancePhilSentence(months(5.7), waiting(4));
    expect(say(parts)).toBe(
      'You can run for about six months on money that is free to spend. 4 things are waiting on you.',
    );
    expect(parts?.filter((part) => part.strong).map((part) => part.text)).toEqual([
      'about six months',
      '4 things',
    ]);
  });

  it('words short and long runways plainly', () => {
    expect(say(buildFinancePhilSentence(months(0.6), waiting(1)))).toBe(
      'You can run for less than a month on money that is free to spend. One thing is waiting on you.',
    );
    expect(say(buildFinancePhilSentence(months(1.2), waiting(0)))).toBe(
      'You can run for about one month on money that is free to spend. Nothing is waiting on you.',
    );
    expect(say(buildFinancePhilSentence(months(14.4), waiting(0)))).toContain('about 14 months');
  });

  it('says what to record when free cash has no burn, and never prints $0 free to spend', () => {
    const dollars = runway({ figure: { value: 90000, unit: 'usd' }, todo: 'Record your spending' });
    expect(say(buildFinancePhilSentence(dollars, waiting(0)))).toBe(
      'You have $90,000 free to spend. Record your spending and I can tell you how long it lasts. Nothing is waiting on you.',
    );

    const zeroCash = runway({ figure: { value: 0, unit: 'usd' }, todo: 'Record your spending' });
    expect(say(buildFinancePhilSentence(zeroCash, waiting(0)))).toBe('Nothing is waiting on you.');

    const zeroWithLine = runway({
      figure: { value: 0, unit: 'usd' },
      line: '$1,828,906 in restricted funds · $261,613/mo planned pace',
    });
    expect(say(buildFinancePhilSentence(zeroWithLine, waiting(2)))).toBe(
      '$1,828,906 in restricted funds · $261,613/mo planned pace. 2 things are waiting on you.',
    );

    const restricted = runway({
      figure: { value: 1828906, unit: 'usd', label: 'in restricted funds' },
      line: '$261,613/mo planned pace · 6 funds',
    });
    expect(say(buildFinancePhilSentence(restricted, waiting(0)))).toBe(
      '$1,828,906 in restricted funds · $261,613/mo planned pace · 6 funds. Nothing is waiting on you.',
    );

    const unknown = runway({ state: 'empty', todo: 'Record a cash balance in Funds' });
    expect(say(buildFinancePhilSentence(unknown, waiting(4)))).toBe(
      'Record a cash balance in Funds and I can tell you how long your money lasts. 4 things are waiting on you.',
    );
    const tangled = runway({ todo: 'Review your cash accounts' });
    expect(say(buildFinancePhilSentence(tangled, waiting(null, 'error')))).toBe(
      'Review your cash accounts and I can tell you how long your money lasts.',
    );
  });

  it('admits a failed read, and stays quiet until something loads', () => {
    const broken = runway({ state: 'error' });
    expect(say(buildFinancePhilSentence(broken, waiting(null, 'error')))).toBe(
      'I could not read your cash balances just now.',
    );
    expect(say(buildFinancePhilSentence(runway({ state: 'loading' }), waiting(2)))).toBe(
      '2 things are waiting on you.',
    );
    expect(
      buildFinancePhilSentence(runway({ state: 'loading' }), waiting(null, 'loading')),
    ).toBeNull();
  });
});
