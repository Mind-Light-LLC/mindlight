import { describe, expect, it } from 'vitest';
import { NO_PHIL_TURN_SIGNALS, readPhilTurnSignals } from './philTurnSignals';

describe('readPhilTurnSignals', () => {
  it('defaults to no status and no backup note for today messages', () => {
    expect(readPhilTurnSignals({ role: 'assistant', content: 'Hi' })).toBe(NO_PHIL_TURN_SIGNALS);
    expect(readPhilTurnSignals(null)).toBe(NO_PHIL_TURN_SIGNALS);
    expect(readPhilTurnSignals('starting_up')).toBe(NO_PHIL_TURN_SIGNALS);
  });

  it('reads a status as a string or as { status }', () => {
    expect(readPhilTurnSignals({ liveStatus: 'starting_up' }).status).toBe('starting_up');
    expect(readPhilTurnSignals({ liveStatus: { status: 'retrying' } }).status).toBe('retrying');
    expect(readPhilTurnSignals({ liveStatus: 'still_working' }).status).toBe('still_working');
  });

  it('ignores an unknown status rather than guessing', () => {
    expect(readPhilTurnSignals({ liveStatus: 'thinking_hard' })).toBe(NO_PHIL_TURN_SIGNALS);
    expect(readPhilTurnSignals({ liveStatus: { status: 7 } })).toBe(NO_PHIL_TURN_SIGNALS);
  });

  it('flags the backup model only on an explicit true', () => {
    expect(readPhilTurnSignals({ answeredByBackupModel: true }).answeredByBackup).toBe(true);
    expect(readPhilTurnSignals({ servedModel: { fallback: true } }).answeredByBackup).toBe(true);
    expect(readPhilTurnSignals({ answeredByBackupModel: 'yes' }).answeredByBackup).toBe(false);
    expect(readPhilTurnSignals({ servedModel: { fallback: 'true' } }).answeredByBackup).toBe(false);
  });
});
