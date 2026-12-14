import { describe, it, expect } from 'vitest';
import { queryKeys } from './queryKeys';

describe('queryKeys', () => {
  describe('structure', () => {
    it('should have all domain key factories', () => {
      const domains = [
        'nonprofits',
        'grants',
        'campaigns',
        'financials',
        'funds',
        'goals',
        'events',
        'dashboard',
        'team',
        'profile',
        'toolkit',
      ];
      domains.forEach((d) => {
        expect(queryKeys).toHaveProperty(d);
        expect(typeof queryKeys[d].all).toBe('function');
      });
    });
  });

  describe('nonprofits', () => {
    it('all() returns base key', () => expect(queryKeys.nonprofits.all()).toEqual(['nonprofits']));
    it('list() returns list key', () =>
      expect(queryKeys.nonprofits.list()).toEqual(['nonprofits', 'list']));
    it('detail(id) includes id', () =>
      expect(queryKeys.nonprofits.detail('abc')).toEqual(['nonprofits', 'detail', 'abc']));
    it('categories() returns categories key', () =>
      expect(queryKeys.nonprofits.categories()).toEqual(['nonprofits', 'categories']));
  });

  describe('grants', () => {
    it('all() returns base key', () => expect(queryKeys.grants.all()).toEqual(['grants']));
    it('list(npId) includes nonprofit id', () =>
      expect(queryKeys.grants.list('np1')).toEqual(['grants', 'list', 'np1']));
    it('detail(id) includes id', () =>
      expect(queryKeys.grants.detail('g1')).toEqual(['grants', 'detail', 'g1']));
    it('discovery(npId)', () =>
      expect(queryKeys.grants.discovery('np1')).toEqual(['grants', 'discovery', 'np1']));
    it('applications(npId)', () =>
      expect(queryKeys.grants.applications('np1')).toEqual(['grants', 'applications', 'np1']));
  });

  describe('campaigns', () => {
    it('list(npId)', () =>
      expect(queryKeys.campaigns.list('np1')).toEqual(['campaigns', 'list', 'np1']));
    it('detail(id)', () =>
      expect(queryKeys.campaigns.detail('c1')).toEqual(['campaigns', 'detail', 'c1']));
  });

  describe('dashboard', () => {
    it('all(npId) includes nonprofit id', () =>
      expect(queryKeys.dashboard.all('np1')).toEqual(['dashboard', 'np1']));
    it('overview(npId)', () =>
      expect(queryKeys.dashboard.overview('np1')).toEqual(['dashboard', 'np1', 'overview']));
    it('donations(npId)', () =>
      expect(queryKeys.dashboard.donations('np1')).toEqual(['dashboard', 'np1', 'donations']));
  });

  describe('team', () => {
    it('list(npId)', () => expect(queryKeys.team.list('np1')).toEqual(['team', 'list', 'np1']));
    it('invitations(npId)', () =>
      expect(queryKeys.team.invitations('np1')).toEqual(['team', 'invitations', 'np1']));
  });

  describe('events', () => {
    it('global()', () => expect(queryKeys.events.global()).toEqual(['events', 'global']));
    it('detail(id)', () =>
      expect(queryKeys.events.detail('e1')).toEqual(['events', 'detail', 'e1']));
  });

  describe('hierarchy principle', () => {
    it('parent key should be a prefix of child keys', () => {
      const parent = queryKeys.grants.all();
      const child = queryKeys.grants.list('np1');
      expect(child.slice(0, parent.length)).toEqual(parent);
    });
  });
});
