import { describe, expect, it } from 'vitest';
import { detectWorldLensIntent } from './worldLensIntent';

describe('detectWorldLensIntent', () => {
  it('reads a lowest-share question as a rank', () => {
    expect(
      detectWorldLensIntent(
        'Where are girls least likely to finish school, and who is working on it?',
      ),
    ).toEqual({ kind: 'rank', code: 'girls_finishing_primary', order: 'lowest', limit: 5 });
  });

  it('reads worst the right way round for a lens where higher is better', () => {
    expect(detectWorldLensIntent('Where is girls finishing primary school worst?')).toMatchObject({
      kind: 'rank',
      order: 'lowest',
    });
    expect(detectWorldLensIntent('Where is poverty worst?')).toMatchObject({
      kind: 'rank',
      code: 'poverty',
      order: 'highest',
    });
  });

  it('reads a threshold, with half as fifty', () => {
    expect(
      detectWorldLensIntent('Countries where fewer than half of girls finish primary'),
    ).toEqual({
      kind: 'where',
      code: 'girls_finishing_primary',
      op: 'below',
      threshold: 50,
    });
    expect(detectWorldLensIntent('Where is poverty above 40%?')).toMatchObject({
      kind: 'where',
      op: 'above',
      threshold: 40,
    });
  });

  it('reads a place for one indicator, and a who question with its cause', () => {
    expect(detectWorldLensIntent('How many adults cannot read in Niger?')).toEqual({
      kind: 'indicator',
      code: 'adult_literacy',
      place: 'Niger',
    });
    expect(detectWorldLensIntent('Who is working on education in Burkina Faso?')).toEqual({
      kind: 'who',
      place: 'Burkina Faso',
      cause: 'Education',
    });
  });

  it('leaves a question with no lens and no place to the crisis path', () => {
    expect(detectWorldLensIntent('what organizations are helping with the earthquake')).toBeNull();
    expect(detectWorldLensIntent('ASPCA')).toBeNull();
  });
});
