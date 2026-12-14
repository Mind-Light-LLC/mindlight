import { describe, expect, it } from 'vitest';
import { statedRolePatch, statedRolePhrase } from './workspaceSetupRole';

describe('statedRolePatch', () => {
  it('writes only the role and department a person stated', () => {
    expect(statedRolePatch('  Program Director  ', ' Programs ')).toEqual({
      job_title: 'Program Director',
      department: 'Programs',
    });
    expect(statedRolePatch('   ', '')).toEqual({});
    expect(statedRolePatch('Bookkeeper', '')).toEqual({ job_title: 'Bookkeeper' });
  });
});

describe('statedRolePhrase', () => {
  it('leaves an unstated role out of the sentence', () => {
    expect(statedRolePhrase('', '')).toBe('');
    expect(statedRolePhrase('Executive Director', 'Operations')).toBe(
      ' as Executive Director in Operations',
    );
    expect(statedRolePhrase('Executive Director', '')).toBe(' as Executive Director');
  });
});
