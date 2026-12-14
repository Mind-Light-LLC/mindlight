import { describe, expect, it } from 'vitest';
import { deShout, isPlaceholderProse, isShouting } from './deShout';

describe('isShouting', () => {
  it('detects a shouted mission statement', () => {
    expect(isShouting('THE MISSION OF MARIN BALLET IS TO PROVIDE EXCELLENT DANCE TRAINING')).toBe(
      true,
    );
  });

  it('leaves ordinary prose alone', () => {
    expect(isShouting('To improve the lives of everyone impacted by this disease.')).toBe(false);
  });

  it('still fires when a stray lowercase letter survives the import', () => {
    // A strict `text === text.toUpperCase()` test misses this, which is why the
    // detector is a ratio.
    expect(isShouting('COMMITTED TO BUILDING A COMMUNITY OF SUPPORT FOR THOSe')).toBe(true);
  });

  it('ignores short strings, which are labels rather than sentences', () => {
    expect(isShouting('HDSA')).toBe(false);
    expect(isShouting('YMCA')).toBe(false);
  });

  it('is not swayed by digits or punctuation', () => {
    expect(isShouting('serving 5,000 families in 2025 across 12 counties')).toBe(false);
  });
});

describe('deShout', () => {
  it('returns non-shouted text byte for byte', () => {
    const original = 'To improve the lives of everyone impacted by Huntington’s disease.';
    expect(deShout(original)).toBe(original);
  });

  it('rewrites a shouted sentence into sentence case', () => {
    expect(deShout('TO ASSIST PEOPLE WITH MENTAL ILLNESS AND THEIR FAMILY CAREGIVERS')).toBe(
      'To assist people with mental illness and their family caregivers',
    );
  });

  it('capitalizes each sentence, not just the first', () => {
    expect(deShout('WE FEED FAMILIES. WE ALSO RUN A CLOTHING BANK.')).toBe(
      'We feed families. We also run a clothing bank.',
    );
  });

  it('restores the organization name as a whole phrase', () => {
    expect(
      deShout('THE MISSION OF MARIN BALLET IS TO PROVIDE EXCELLENT DANCE TRAINING', {
        properNouns: ['Marin Ballet'],
      }),
    ).toBe('The mission of Marin Ballet is to provide excellent dance training');
  });

  it('does NOT capitalize common words merely because they appear in the org name', () => {
    // The whole reason phrases are matched instead of words. "disease" and
    // "society" are in the name and must stay lowercase on their own.
    const out = deShout(
      'WE FUND RESEARCH INTO THIS DISEASE AND SUPPORT EVERY FAMILY IN OUR SOCIETY',
      { properNouns: ["Huntington's Disease Society of America"] },
    );
    expect(out).toBe('We fund research into this disease and support every family in our society');
  });

  it('restores a multi-word name that spans the sentence', () => {
    expect(
      deShout('HUNTINGTON’S DISEASE SOCIETY OF AMERICA FUNDS RESEARCH AND CARE', {
        properNouns: ['Huntington’s Disease Society of America'],
      }),
    ).toBe('Huntington’s Disease Society of America funds research and care');
  });

  it('keeps unambiguous acronyms uppercase', () => {
    expect(deShout('WE PROVIDE HIV EDUCATION AND CPR TRAINING TO EVERY FAMILY')).toBe(
      'We provide HIV education and CPR training to every family',
    );
  });

  it('does NOT uppercase an acronym that is also an ordinary word', () => {
    // Caught on real production rows: WHO (World Health Organization) turned
    // "patients who cannot afford care" into "patients WHO cannot afford care".
    // Same class of bug for AIDS, SNAP, STEM and STEAM, all since removed.
    expect(deShout('WE HELP PATIENTS WHO CANNOT AFFORD PROPER CARE EACH YEAR')).toBe(
      'We help patients who cannot afford proper care each year',
    );
    expect(deShout('THIS PROGRAM AIDS EVERY FAMILY THAT WALKS THROUGH OUR DOOR')).toBe(
      'This program aids every family that walks through our door',
    );
  });

  it('restores always-capitalized names the org name cannot reach', () => {
    expect(deShout('WE SERVE FAMILIES ACROSS CALIFORNIA AND THROUGHOUT THE UNITED STATES')).toBe(
      'We serve families across California and throughout the United States',
    );
  });

  it('restores faith and demonym words, which this corpus is full of', () => {
    expect(deShout('TO PRACTICE AND SHARE THE VALUES OF ISLAM WITH EVERY MUSLIM FAMILY')).toBe(
      'To practice and share the values of Islam with every Muslim family',
    );
    expect(deShout('WE REMOVE BARRIERS FOR LATINO AND HISPANIC COMMUNITIES HERE')).toBe(
      'We remove barriers for Latino and Hispanic communities here',
    );
  });

  it('keeps a two-word state name whole', () => {
    expect(deShout('OUR PROGRAMS REACH EVERY COUNTY IN NORTH CAROLINA EACH YEAR')).toBe(
      'Our programs reach every county in North Carolina each year',
    );
  });

  it('leaves digits and legal citations intact', () => {
    expect(deShout('WE SERVED 5,000 FAMILIES ACROSS 12 COUNTIES LAST YEAR')).toBe(
      'We served 5,000 families across 12 counties last year',
    );
  });

  it('prefers the longer phrase when a city sits inside the org name', () => {
    expect(
      deShout('THE PASADENA COMMUNITY FOUNDATION SERVES PASADENA FAMILIES', {
        properNouns: ['Pasadena', 'Pasadena Community Foundation'],
      }),
    ).toBe('The Pasadena Community Foundation serves Pasadena families');
  });

  it('ignores a proper noun that is itself shouted, rather than re-shouting', () => {
    expect(
      deShout('WE SERVE EVERY FAMILY IN THE GREATER METRO REGION EACH YEAR', {
        properNouns: ['GREATER METRO REGION'],
      }),
    ).toBe('We serve every family in the greater metro region each year');
  });
});

describe('isPlaceholderProse', () => {
  it.each(['SEE SCHEDULE O', 'SEE SCH O', 'See below', 'N/A', 'None', 'not applicable'])(
    'treats %s as empty',
    (value) => {
      expect(isPlaceholderProse(value)).toBe(true);
    },
  );

  it('treats null, undefined and blank as empty', () => {
    expect(isPlaceholderProse(null)).toBe(true);
    expect(isPlaceholderProse(undefined)).toBe(true);
    expect(isPlaceholderProse('   ')).toBe(true);
  });

  it('keeps real prose that happens to start with a word beginning "see"', () => {
    expect(isPlaceholderProse('Seeds of Change plants urban gardens.')).toBe(false);
  });

  it('keeps an ordinary mission statement', () => {
    expect(isPlaceholderProse('To improve the lives of everyone impacted by HD.')).toBe(false);
  });
});
