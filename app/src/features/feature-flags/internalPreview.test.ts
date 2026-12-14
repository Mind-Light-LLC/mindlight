import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INTERNAL_PREVIEW_STORAGE_KEY,
  INTERNAL_PREVIEW_WILDCARD_KEY,
  clearInternalPreviewOverrides,
  isInternalMindlightEmail,
  readInternalPreviewOverrides,
  resolveEffectiveOrgFlag,
  setInternalPreviewOverride,
} from './index';

describe('isInternalMindlightEmail', () => {
  it('accepts valid @mindlight.studio emails case-insensitively with trimming', () => {
    expect(isInternalMindlightEmail('dishant@mindlight.studio')).toBe(true);
    expect(isInternalMindlightEmail('  Dishant@MindLight.Studio  ')).toBe(true);
    expect(isInternalMindlightEmail('alex.kim+preview@MINDLIGHT.STUDIO')).toBe(true);
  });

  it('rejects null, empty, malformed, lookalike, and external emails', () => {
    expect(isInternalMindlightEmail(null)).toBe(false);
    expect(isInternalMindlightEmail(undefined)).toBe(false);
    expect(isInternalMindlightEmail('')).toBe(false);
    expect(isInternalMindlightEmail('   ')).toBe(false);
    expect(isInternalMindlightEmail('@mindlight.studio')).toBe(false);
    expect(isInternalMindlightEmail('a@b@mindlight.studio')).toBe(false);
    expect(isInternalMindlightEmail('user name@mindlight.studio')).toBe(false);
    expect(isInternalMindlightEmail('user@sub.mindlight.studio')).toBe(false);
    expect(isInternalMindlightEmail('user@evil-mindlight.studio')).toBe(false);
    expect(isInternalMindlightEmail('user@mindlight.studio.evil.com')).toBe(false);
    expect(isInternalMindlightEmail('founder@rivertown.org')).toBe(false);
  });
});

describe('internal preview storage helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('reads, sets, removes, and clears overrides safely in localStorage', () => {
    expect(INTERNAL_PREVIEW_STORAGE_KEY).toBe('ml_internal_flag_preview_v1');
    expect(readInternalPreviewOverrides()).toEqual({});

    const afterEnable = setInternalPreviewOverride('phil.actors_runtime', true);
    expect(afterEnable).toEqual({ 'phil.actors_runtime': true });
    expect(readInternalPreviewOverrides()).toEqual({ 'phil.actors_runtime': true });
    expect(window.localStorage.getItem(INTERNAL_PREVIEW_STORAGE_KEY)).toBe(
      JSON.stringify({ 'phil.actors_runtime': true }),
    );

    const afterSecond = setInternalPreviewOverride(INTERNAL_PREVIEW_WILDCARD_KEY, true);
    expect(afterSecond).toEqual({ 'phil.actors_runtime': true, '*': true });

    const afterRemoveOne = setInternalPreviewOverride('phil.actors_runtime', null);
    expect(afterRemoveOne).toEqual({ '*': true });

    const afterClear = clearInternalPreviewOverrides();
    expect(afterClear).toEqual({});
    expect(window.localStorage.getItem(INTERNAL_PREVIEW_STORAGE_KEY)).toBeNull();
  });

  it('sanitizes malformed or non-boolean storage payloads without throwing', () => {
    window.localStorage.setItem(INTERNAL_PREVIEW_STORAGE_KEY, '{not-json');
    expect(readInternalPreviewOverrides()).toEqual({});

    window.localStorage.setItem(INTERNAL_PREVIEW_STORAGE_KEY, JSON.stringify(['a', true]));
    expect(readInternalPreviewOverrides()).toEqual({});

    window.localStorage.setItem(
      INTERNAL_PREVIEW_STORAGE_KEY,
      JSON.stringify({
        'phil.manage_page': true,
        'bad.string': 'true',
        'bad.number': 1,
        '   ': true,
      }),
    );
    expect(readInternalPreviewOverrides()).toEqual({ 'phil.manage_page': true });
  });

  it('never throws when localStorage access throws (private browsing / SSR fallback)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    expect(readInternalPreviewOverrides()).toEqual({});
    expect(setInternalPreviewOverride('phil.manage_page', true)).toEqual({
      'phil.manage_page': true,
    });
    expect(clearInternalPreviewOverrides()).toEqual({});
  });
});

describe('resolveEffectiveOrgFlag', () => {
  it('always returns orgEnabled for non-@mindlight.studio users, ignoring all overrides', () => {
    const overrides = { 'phil.actors_runtime': true, 'tasks.task_bank': false, '*': true };

    expect(
      resolveEffectiveOrgFlag({
        flagKey: 'phil.actors_runtime',
        orgEnabled: false,
        userEmail: 'founder@rivertown.org',
        overrides,
      }),
    ).toBe(false);

    expect(
      resolveEffectiveOrgFlag({
        flagKey: 'tasks.task_bank',
        orgEnabled: true,
        userEmail: 'founder@rivertown.org',
        overrides,
      }),
    ).toBe(true);

    expect(
      resolveEffectiveOrgFlag({
        flagKey: 'phil.actors_runtime',
        orgEnabled: false,
        userEmail: null,
        overrides,
      }),
    ).toBe(false);
  });

  it('honors explicit boolean overrides and wildcard preview for @mindlight.studio users', () => {
    expect(
      resolveEffectiveOrgFlag({
        flagKey: 'phil.actors_runtime',
        orgEnabled: false,
        userEmail: 'teammate@mindlight.studio',
        overrides: { 'phil.actors_runtime': true },
      }),
    ).toBe(true);

    expect(
      resolveEffectiveOrgFlag({
        flagKey: 'tasks.task_bank',
        orgEnabled: true,
        userEmail: 'teammate@mindlight.studio',
        overrides: { 'tasks.task_bank': false, '*': true },
      }),
    ).toBe(false);

    expect(
      resolveEffectiveOrgFlag({
        flagKey: 'org.record_model_v2',
        orgEnabled: false,
        userEmail: 'TEAMMATE@MINDLIGHT.STUDIO',
        overrides: { '*': true },
      }),
    ).toBe(true);

    expect(
      resolveEffectiveOrgFlag({
        flagKey: 'org.record_model_v2',
        orgEnabled: false,
        userEmail: 'teammate@mindlight.studio',
        overrides: {},
      }),
    ).toBe(false);
  });

  it('ignores prototype keys on overrides object', () => {
    expect(
      resolveEffectiveOrgFlag({
        flagKey: 'toString',
        orgEnabled: false,
        userEmail: 'teammate@mindlight.studio',
        overrides: {},
      }),
    ).toBe(false);
  });
});
