import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearCsvPortProgress,
  getAllCsvPortProgress,
  getCsvPortProgress,
  publishCsvPortProgress,
  subscribeCsvPortProgress,
  type CsvPortProgressEvent,
} from './csvPortProgressStore';

describe('csvPortProgressStore', () => {
  beforeEach(() => {
    clearCsvPortProgress();
  });

  it('publishes, normalizes provider keys, notifies subscribers, and clears selectively or globally', () => {
    const events: Array<CsvPortProgressEvent | null> = [];
    const unsub = subscribeCsvPortProgress((latest) => {
      events.push(latest);
    });

    publishCsvPortProgress({
      provider: '  Apricot ',
      providerName: 'Apricot',
      status: 'running',
      rowsProcessed: 2000,
      totalRows: 10000,
      sliceIndex: 1,
      totalSlices: 5,
      quarantinedCount: 0,
    });

    expect(getCsvPortProgress('APRICOT')?.rowsProcessed).toBe(2000);
    expect(Object.keys(getAllCsvPortProgress())).toEqual(['apricot']);
    expect(events).toHaveLength(1);

    clearCsvPortProgress('apricot');
    expect(getCsvPortProgress('apricot')).toBeNull();
    unsub();
  });
});
