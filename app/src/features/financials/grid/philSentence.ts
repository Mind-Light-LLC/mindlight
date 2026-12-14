/**
 * The sentence under the Finances title, in Phil's voice (spec.md, "The page").
 * Built by code from the runway and waiting faces: not a model call. When a number
 * is missing it says what to record instead, and it never guesses one.
 */
import type { RunwayFace } from './cards/page/runwayFace';
import type { WaitingFace } from './cards/page/waitingFace';

/** One run of text. `strong` runs are the numbers the eye should land on. */
export interface PhilSentencePart {
  text: string;
  strong: boolean;
}

/** Whole months up to a year read as words; longer runways read as numerals. */
const WORDS = 'zero one two three four five six seven eight nine ten eleven twelve'.split(' ');

const plain = (text: string): PhilSentencePart => ({ text, strong: false });
const strong = (text: string): PhilSentencePart => ({ text, strong: true });
const usd = (n: number): string => `$${Math.round(n).toLocaleString('en-US')}`;

function monthsInWords(months: number): string {
  if (months < 1) return 'less than a month';
  const whole = Math.round(months);
  const word = WORDS[whole] ?? String(whole);
  return `about ${word} ${whole === 1 ? 'month' : 'months'}`;
}

function withPeriod(text: string): string {
  const clean = text.trim();
  if (!clean) return '';
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function runwayParts(runway: RunwayFace): PhilSentencePart[] {
  if (runway.state === 'loading') return [];
  if (runway.state === 'error') return [plain('I could not read your cash balances just now.')];
  const figure = runway.figure;
  if (figure?.unit === 'months') {
    return [
      plain('You can run for '),
      strong(monthsInWords(figure.value)),
      plain(' on money that is free to spend.'),
    ];
  }
  if (figure?.unit === 'usd') {
    if (figure.value <= 0) {
      const summary = withPeriod(runway.line);
      return summary ? [plain(summary)] : [];
    }
    if (figure.label === 'in restricted funds') {
      const suffix = runway.line.trim() ? ` · ${runway.line.trim()}` : '';
      return [strong(usd(figure.value)), plain(` in restricted funds${suffix}.`)];
    }
    if (figure.label === '/ mo planned') {
      const suffix = runway.line.trim() ? ` · ${runway.line.trim()}` : '';
      return [strong(`${usd(figure.value)}/mo`), plain(` planned${suffix}.`)];
    }
    if (runway.todo) {
      return [
        plain('You have '),
        strong(usd(figure.value)),
        plain(` free to spend. ${runway.todo} and I can tell you how long it lasts.`),
      ];
    }
    return [plain('You have '), strong(usd(figure.value)), plain(' free to spend.')];
  }
  if (!runway.todo) return [];
  return [plain(`${runway.todo} and I can tell you how long your money lasts.`)];
}

function waitingParts(waiting: WaitingFace): PhilSentencePart[] {
  if (waiting.state !== 'ready' || waiting.count === null) return [];
  if (waiting.count === 0) return [plain('Nothing is waiting on you.')];
  if (waiting.count === 1) return [strong('One thing'), plain(' is waiting on you.')];
  return [strong(`${waiting.count} things`), plain(' are waiting on you.')];
}

/** The page's sentence, or null while nothing has loaded. */
export function buildFinancePhilSentence(
  runway: RunwayFace,
  waiting: WaitingFace,
): PhilSentencePart[] | null {
  const first = runwayParts(runway);
  const second = waitingParts(waiting);
  if (first.length === 0 && second.length === 0) return null;
  return first.length && second.length ? [...first, plain(' '), ...second] : [...first, ...second];
}
