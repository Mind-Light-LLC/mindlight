import { describe, expect, it } from 'vitest';
import { mergeAccountProfileIntoPhilRuntime } from './mergeAccountProfileIntoPhilRuntime';

describe('mergeAccountProfileIntoPhilRuntime', () => {
  it('merges profiles row into runtime.userProfile.mindlight_account_center', () => {
    const runtime = {
      userProfile: { display_name: 'Pat', communication_preferences: {} },
      memberContext: null,
    };
    const account = {
      full_name: 'Pat Smith',
      phone: '555',
      job_title: 'ED',
      department: 'Executive',
      birth_date: '1990-01-01',
      emergency_contact_name: 'Sam',
      emergency_contact_phone: '999',
      avatar_url: 'https://x.test/a.png',
    };
    const next = mergeAccountProfileIntoPhilRuntime(runtime, 'user-1', account) as Record<
      string,
      unknown
    >;
    const up = next.userProfile as Record<string, unknown>;
    expect(up.display_name).toBe('Pat Smith');
    expect(up.profile_id).toBe('user-1');
    const mc = up.mindlight_account_center as Record<string, unknown>;
    expect(mc.phone).toBe('555');
    expect(mc.job_title).toBe('ED');
    expect(mc.profile_photo_set).toBe(true);
    expect(up.avatar_url).toBe('https://x.test/a.png');
  });

  it('returns runtime unchanged when account profile missing', () => {
    const runtime = { userProfile: { a: 1 } };
    expect(mergeAccountProfileIntoPhilRuntime(runtime, 'u', null)).toBe(runtime);
  });
});
