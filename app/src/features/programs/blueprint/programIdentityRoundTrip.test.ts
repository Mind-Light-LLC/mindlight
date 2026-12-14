import { describe, expect, it } from 'vitest';
import { PROGRAM_DRAFT_CONTRACT, toCreateData, toUpdateData } from './programDraftContract';
import { programRecordToDraft } from './programRecordToDraft';
import { templateToDraft } from './templateToDraft';
import { PROGRAM_TEMPLATES } from '../templates';

/**
 * `cover_image_url`, `public_blurb` and `show_in_public_profile` are real
 * columns that the sheet never exposed. The cover was round-tripped through the
 * passthrough blob and the other two were dropped entirely, so a program
 * created through the sheet could not have a cover, could not have a blurb, and
 * could not be published. These tests pin the whole loop: create sends them,
 * edit reads them back, and an edit never clears what it did not touch.
 */
describe('program identity round trip', () => {
  it('sends the three identity columns on create', () => {
    const draft = {
      ...PROGRAM_DRAFT_CONTRACT.empty(),
      name: 'Mentoring',
      cover_image_url: 'https://cdn.example/cover.webp',
      public_blurb: 'Weekly one-on-one mentoring for K-12 students.',
      show_in_public_profile: true,
    };
    expect(toCreateData(draft)).toMatchObject({
      cover_image_url: 'https://cdn.example/cover.webp',
      public_blurb: 'Weekly one-on-one mentoring for K-12 students.',
      show_in_public_profile: true,
    });
  });

  it('reads them back off an existing record', () => {
    const draft = programRecordToDraft({
      id: 'p1',
      name: 'Mentoring',
      cover_image_url: 'https://cdn.example/cover.webp',
      public_blurb: 'Weekly one-on-one mentoring.',
      show_in_public_profile: true,
    });
    expect(draft.cover_image_url).toBe('https://cdn.example/cover.webp');
    expect(draft.public_blurb).toBe('Weekly one-on-one mentoring.');
    expect(draft.show_in_public_profile).toBe(true);
  });

  it('an edit that touches nothing keeps the cover it arrived with', () => {
    const draft = programRecordToDraft({
      id: 'p1',
      name: 'Mentoring',
      cover_image_url: 'https://cdn.example/cover.webp',
    });
    expect(toUpdateData(draft).cover_image_url).toBe('https://cdn.example/cover.webp');
  });

  it('clearing the cover actually clears it, rather than silently restoring it', () => {
    // The old passthrough path made this impossible: the update spread the
    // stored value back over whatever the sheet had done.
    const draft = {
      ...programRecordToDraft({
        id: 'p1',
        name: 'Mentoring',
        cover_image_url: 'https://cdn.example/cover.webp',
      }),
      cover_image_url: null,
    };
    expect(toUpdateData(draft).cover_image_url).toBeNull();
  });

  it('a record with no public fields is private and blurbless', () => {
    const draft = programRecordToDraft({ id: 'p1', name: 'Mentoring' });
    expect(draft.show_in_public_profile).toBe(false);
    expect(draft.public_blurb).toBeNull();
    expect(draft.cover_image_url).toBeNull();
  });

  it('cloning a template never publishes it as a side effect', () => {
    const draft = templateToDraft(PROGRAM_TEMPLATES[0]);
    expect(draft.show_in_public_profile).toBe(false);
    expect(draft.cover_image_url).toBeNull();
  });

  it('parse accepts the identity fields, so the Edge mirror stays in step', () => {
    const result = PROGRAM_DRAFT_CONTRACT.validate({
      ...PROGRAM_DRAFT_CONTRACT.empty(),
      name: 'Mentoring',
      cover_image_url: 'https://cdn.example/cover.webp',
      public_blurb: 'A blurb.',
      show_in_public_profile: true,
    });
    expect('issues' in result).toBe(false);
    if (!('issues' in result)) {
      expect(result.draft.cover_image_url).toBe('https://cdn.example/cover.webp');
      expect(result.draft.show_in_public_profile).toBe(true);
    }
  });
});
