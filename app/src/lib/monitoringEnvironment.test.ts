import { describe, expect, it } from 'vitest';
import { monitoringBuiltOn, monitoringEnvironment } from './monitoringEnvironment';

describe('monitoringEnvironment', () => {
  it('reads the apex and www as production, whichever host serves them', () => {
    expect(monitoringEnvironment('www.mindlight.studio', 'production')).toBe('production');
    expect(monitoringEnvironment('MindLight.Studio', 'production')).toBe('production');
  });

  it('reads the AWS staging names as staging, though the build says production', () => {
    expect(monitoringEnvironment('aws.mindlight.studio', 'production')).toBe('staging');
    expect(monitoringEnvironment('d2bm3hz2jy2f0h.cloudfront.net', 'production')).toBe('staging');
  });

  it('keeps unknown production-mode hosts and local servers out of production', () => {
    expect(monitoringEnvironment('preview.example.net', 'production')).toBe('preview');
    expect(monitoringEnvironment('localhost', 'development')).toBe('development');
    expect(monitoringEnvironment('127.0.0.1', 'production')).toBe('preview');
  });
});

describe('monitoringBuiltOn', () => {
  it('passes aws through and calls anything else local', () => {
    expect(monitoringBuiltOn('aws')).toBe('aws');
    expect(monitoringBuiltOn('other-host')).toBe('local');
    expect(monitoringBuiltOn(undefined)).toBe('local');
    expect(monitoringBuiltOn('other')).toBe('local');
  });
});
