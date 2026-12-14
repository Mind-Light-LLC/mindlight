import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { getAppTileBackground, IntegrationAppIcon } from './integrationAppLogos';
import type { IntegrationKey } from './integrationsDataA';

const ALL_KEYS: ReadonlyArray<IntegrationKey> = [
  'salesforce',
  'hubspot',
  'blackbaud',
  'keela',
  'quickbooks',
  'stripe',
  'givebutter',
  'everyorg',
  'submittable',
  'apricot',
  'monday',
  'googledrive',
  'csv',
  'context',
  'memory',
  'staff',
];

describe('integrationAppLogos', () => {
  it('returns white, cream, or gradient tile backgrounds for all 16 sources', () => {
    expect(getAppTileBackground('salesforce')).toBe('#ffffff');
    expect(getAppTileBackground('givebutter')).toBe('#fffdf5');
    expect(getAppTileBackground('keela')).toContain('linear-gradient');
    expect(getAppTileBackground('everyorg')).toContain('linear-gradient');
    expect(getAppTileBackground('apricot')).toContain('linear-gradient');
    expect(getAppTileBackground('csv')).toContain('linear-gradient');
    expect(getAppTileBackground('context')).toContain('linear-gradient');
    expect(getAppTileBackground('memory')).toContain('linear-gradient');
    expect(getAppTileBackground('staff')).toContain('linear-gradient');
  });

  it('renders either a real brand asset img or an SVG icon across every source key', () => {
    for (const key of ALL_KEYS) {
      const { container } = render(<IntegrationAppIcon keyName={key} />);
      const hasGraphic = Boolean(container.querySelector('img, svg'));
      expect(hasGraphic).toBe(true);
    }
  });
});
