import { describe, expect, it } from 'vitest';
import { DONORS, YEARS } from './donorsData';

describe('donor example consistency', () => {
  it.each(DONORS)('$name has no gifts plotted after the recorded last gift year', (donor) => {
    const lastYear = Number(donor.last.slice(-4));
    expect(donor.byYear).toHaveLength(YEARS.length);
    for (let index = 0; index < YEARS.length; index += 1) {
      if (Number(YEARS[index]) > lastYear) expect(donor.byYear[index]).toBe(0);
    }
    expect(donor.byYear.reduce((total, amount) => total + amount, 0)).toBe(
      Number(donor.total.replace(/[$,]/g, '')),
    );
  });
});
