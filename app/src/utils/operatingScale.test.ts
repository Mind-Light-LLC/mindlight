import { describe, it, expect } from 'vitest';
import {
  inferOperatingScale,
  isVisibleAtZoom,
  getScalePriorityBoost,
  getScaleGlow,
  SCALE_ZOOM_THRESHOLDS,
  SCALE_META,
} from './operatingScale';

describe('operatingScale', () => {
  // ─── SCALE_ZOOM_THRESHOLDS ──────────────────────────────────────────────────
  describe('SCALE_ZOOM_THRESHOLDS', () => {
    it('global is always visible (threshold = 1)', () => {
      expect(SCALE_ZOOM_THRESHOLDS.global).toBe(1);
    });

    it('local requires the most zoom (threshold = 7.5)', () => {
      expect(SCALE_ZOOM_THRESHOLDS.local).toBe(7.5);
    });

    it('local threshold is higher than regional which is higher than national', () => {
      expect(SCALE_ZOOM_THRESHOLDS.local).toBeGreaterThan(SCALE_ZOOM_THRESHOLDS.regional);
      expect(SCALE_ZOOM_THRESHOLDS.regional).toBeGreaterThan(SCALE_ZOOM_THRESHOLDS.national);
      expect(SCALE_ZOOM_THRESHOLDS.national).toBeGreaterThan(SCALE_ZOOM_THRESHOLDS.global);
    });
  });

  // ─── SCALE_META ────────────────────────────────────────────────────────────
  describe('SCALE_META', () => {
    it('all 4 tiers have metadata', () => {
      expect(Object.keys(SCALE_META)).toEqual(['global', 'national', 'regional', 'local']);
    });

    it('each tier has label, shortLabel, glowColor, glowSize, priorityBoost', () => {
      for (const meta of Object.values(SCALE_META)) {
        expect(meta).toHaveProperty('label');
        expect(meta).toHaveProperty('shortLabel');
        expect(meta).toHaveProperty('glowColor');
        expect(meta).toHaveProperty('glowSize');
        expect(meta).toHaveProperty('priorityBoost');
      }
    });

    it('local has the highest priority boost', () => {
      expect(SCALE_META.local.priorityBoost).toBeGreaterThan(SCALE_META.national.priorityBoost);
    });

    it('global and national have zero priority boost', () => {
      expect(SCALE_META.global.priorityBoost).toBe(0);
      expect(SCALE_META.national.priorityBoost).toBe(0);
    });
  });

  // ─── inferOperatingScale ───────────────────────────────────────────────────
  describe('inferOperatingScale', () => {
    it('returns local for null/undefined', () => {
      expect(inferOperatingScale(null)).toBe('local');
      expect(inferOperatingScale(undefined)).toBe('local');
    });

    it('respects explicit operating_scale column: global', () => {
      expect(inferOperatingScale({ operating_scale: 'global' })).toBe('global');
    });

    it('respects explicit operating_scale column: national', () => {
      expect(inferOperatingScale({ operating_scale: 'national' })).toBe('national');
    });

    it('treats "international" operating_scale as global', () => {
      expect(inferOperatingScale({ operating_scale: 'international' })).toBe('global');
    });

    it('reads service_area for international → global', () => {
      expect(inferOperatingScale({ service_area: 'international' })).toBe('global');
      expect(inferOperatingScale({ service_area: 'global outreach' })).toBe('global');
    });

    it('reads service_area for national', () => {
      expect(inferOperatingScale({ service_area: 'national' })).toBe('national');
      expect(inferOperatingScale({ service_area: 'nationwide' })).toBe('national');
    });

    it('reads service_area for regional', () => {
      expect(inferOperatingScale({ service_area: 'regional' })).toBe('regional');
      expect(inferOperatingScale({ service_area: 'statewide' })).toBe('regional');
    });

    it('reads service_area for local', () => {
      expect(inferOperatingScale({ service_area: 'local' })).toBe('local');
    });

    // The three tests that used to live here asserted that free-text prose promoted
    // an organization's tier: `category` containing "relief", and `description`
    // containing "internationally" or "statewide". That scan is the defect this
    // module was rewritten to remove. Measured across 3,281 Los Angeles
    // organizations it promoted a WORLD WAR II veterans group and three charter
    // schools into the tier that renders at the default camera. Scope now comes from
    // filed IRS structure, NTEE, an explicit service_area, or name shape.
    it('does not promote a tier from prose in description', () => {
      expect(
        inferOperatingScale({ description: 'We operate internationally across 30 countries.' }),
      ).toBe('local');
      expect(inferOperatingScale({ description: 'We serve statewide communities.' })).toBe('local');
    });

    it('does not promote a tier from the category label', () => {
      // "relief" in a category used to mean global, which made every disaster-relief
      // and hunger-relief organization render from space.
      expect(inferOperatingScale({ category: 'International Relief' })).toBe('local');
    });

    it('still reads an explicit service_area, which is a claim about scope', () => {
      expect(inferOperatingScale({ service_area: 'Serves internationally' })).toBe('global');
      expect(
        inferOperatingScale({
          name: 'GOETHE INTERNATIONAL CHARTER SCHOOLS',
          service_area: 'local',
        }),
      ).toBe('local');
    });

    it('defaults to local when no signals match', () => {
      expect(inferOperatingScale({ name: "Bob's Community Garden" })).toBe('local');
    });

    it('explicit operating_scale wins over service_area', () => {
      expect(inferOperatingScale({ operating_scale: 'local', service_area: 'national' })).toBe(
        'local',
      );
    });
  });

  // ─── isVisibleAtZoom ───────────────────────────────────────────────────────
  describe('isVisibleAtZoom', () => {
    it('global is visible at any zoom', () => {
      expect(isVisibleAtZoom({ operating_scale: 'global' }, 1)).toBe(true);
      expect(isVisibleAtZoom({ operating_scale: 'global' }, 3.5)).toBe(true);
      expect(isVisibleAtZoom({ operating_scale: 'global' }, 10)).toBe(true);
    });

    it('national is NOT visible below zoom 3.5', () => {
      expect(isVisibleAtZoom({ operating_scale: 'national' }, 2)).toBe(false);
      expect(isVisibleAtZoom({ operating_scale: 'national' }, 3.4)).toBe(false);
    });

    it('national IS visible at zoom 3.5 and above', () => {
      expect(isVisibleAtZoom({ operating_scale: 'national' }, 3.5)).toBe(true);
      expect(isVisibleAtZoom({ operating_scale: 'national' }, 6)).toBe(true);
    });

    it('regional is NOT visible below zoom 5.5', () => {
      expect(isVisibleAtZoom({ operating_scale: 'regional' }, 5)).toBe(false);
    });

    it('regional IS visible at zoom 5.5 and above', () => {
      expect(isVisibleAtZoom({ operating_scale: 'regional' }, 5.5)).toBe(true);
    });

    it('local is NOT visible below zoom 7.5', () => {
      expect(isVisibleAtZoom({ operating_scale: 'local' }, 7)).toBe(false);
    });

    it('local IS visible at zoom 7.5 and above', () => {
      expect(isVisibleAtZoom({ operating_scale: 'local' }, 7.5)).toBe(true);
      expect(isVisibleAtZoom({ operating_scale: 'local' }, 12)).toBe(true);
    });
  });

  // ─── getScalePriorityBoost ─────────────────────────────────────────────────
  describe('getScalePriorityBoost', () => {
    it('returns local boost when zoomed into a community (zoom >= 7.5)', () => {
      const boost = getScalePriorityBoost({ operating_scale: 'local' }, 8);
      expect(boost).toBeGreaterThan(0);
    });

    it('returns 0 for local when not yet at local zoom level', () => {
      const boost = getScalePriorityBoost({ operating_scale: 'local' }, 5);
      expect(boost).toBe(0);
    });

    it('returns 0 for global (global org doesnt need local priority boost)', () => {
      const boost = getScalePriorityBoost({ operating_scale: 'global' }, 10);
      expect(boost).toBe(0);
    });
  });

  // ─── getScaleGlow ──────────────────────────────────────────────────────────
  describe('getScaleGlow', () => {
    it('returns a non-empty string', () => {
      const glow = getScaleGlow({ operating_scale: 'local' });
      expect(typeof glow).toBe('string');
      expect(glow.length).toBeGreaterThan(0);
    });

    it('glow value contains rgba color from SCALE_META', () => {
      const glow = getScaleGlow({ operating_scale: 'global' });
      expect(glow).toContain('rgba(212, 175, 55'); // gold
    });

    it('different scales produce different glows', () => {
      const localGlow = getScaleGlow({ operating_scale: 'local' });
      const globalGlow = getScaleGlow({ operating_scale: 'global' });
      expect(localGlow).not.toBe(globalGlow);
    });
  });
});
