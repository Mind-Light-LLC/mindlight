import { describe, it, expect } from 'vitest';
import {
  API_KEY_PROVIDER_SPECS,
  API_KEY_PROVIDER_KEYS,
  apiKeySpecFor,
  apiKeyValuesComplete,
  apiKeyConnectPayload,
} from './apiKeyProviders';

/**
 * The property under test is agreement with the adapters. Each spec field name
 * is destructured by name inside `connect()` on the Edge side, and a rename on
 * either side produces a "credential is required" failure that reads like the
 * provider rejected the key.
 */

describe('API key provider specs', () => {
  it('covers every direct and spec-driven pasted-key connector', () => {
    expect([...API_KEY_PROVIDER_KEYS].sort()).toEqual(
      'bloomerang,brex,donorbox,donorperfect,eventbrite,givebutter,givebutter-crm,jotform,kindful,mailerlite,monday,neoncrm,ramp,submittable,zeffy'.split(
        ',',
      ),
    );
  });

  it('does not include Little Green Light, which has its own modal', () => {
    expect(API_KEY_PROVIDER_KEYS).not.toContain('littlegreenlight');
  });

  it.each([
    ['bloomerang', ['apiKey']],
    ['donorperfect', ['apiKey']],
    ['kindful', ['apiKey']],
    ['monday', ['apiKey']],
    ['neoncrm', ['orgId', 'apiKey']],
    ['donorbox', ['apiUser', 'apiKey']],
    ['submittable', ['apiUser', 'apiKey']],
    ['ramp', ['apiKey']],
    ['zeffy', ['apiKey']],
  ])('%s declares the field names its adapter destructures', (key, expected) => {
    const spec = apiKeySpecFor(key);
    expect(spec).not.toBeNull();
    expect(spec!.fields.map((f) => f.name)).toEqual(expected);
  });

  it('marks every credential field secret and leaves the Neon org id visible', () => {
    for (const spec of API_KEY_PROVIDER_SPECS) {
      for (const field of spec.fields) {
        expect(field.secret).toBe(field.name === 'apiKey');
      }
    }
  });

  it('returns null for a connector that does not take a pasted key', () => {
    expect(apiKeySpecFor('salesforce')).toBeNull();
    expect(apiKeySpecFor(null)).toBeNull();
    expect(apiKeySpecFor(undefined)).toBeNull();
  });
});

describe('apiKeyValuesComplete', () => {
  const neon = apiKeySpecFor('neoncrm')!;
  const bloomerang = apiKeySpecFor('bloomerang')!;

  it('requires every declared field, not just the key', () => {
    expect(apiKeyValuesComplete(neon, { apiKey: 'k' })).toBe(false);
    expect(apiKeyValuesComplete(neon, { orgId: 'acme', apiKey: 'k' })).toBe(true);
  });

  it('treats whitespace as absent', () => {
    // The case a bare truthiness check passes and the adapter then rejects
    // server-side under a message that reads like an outage.
    expect(apiKeyValuesComplete(bloomerang, { apiKey: '   ' })).toBe(false);
    expect(apiKeyValuesComplete(neon, { orgId: ' ', apiKey: 'k' })).toBe(false);
  });

  it('is false when a field is missing entirely', () => {
    expect(apiKeyValuesComplete(bloomerang, {})).toBe(false);
  });
});

describe('apiKeyConnectPayload', () => {
  it('trims values', () => {
    const spec = apiKeySpecFor('kindful')!;
    expect(apiKeyConnectPayload(spec, { apiKey: '  token  ' })).toEqual({ apiKey: 'token' });
  });

  it('forwards only the fields the spec declares', () => {
    const spec = apiKeySpecFor('bloomerang')!;
    const payload = apiKeyConnectPayload(spec, { apiKey: 'k', orgId: 'leaked', nonprofitId: 'x' });
    expect(payload).toEqual({ apiKey: 'k' });
  });

  it('requires the Submittable account email and omits a blank optional Donorbox email', () => {
    const submittable = apiKeySpecFor('submittable')!;
    expect(submittable.fields.find((field) => field.name === 'apiUser')?.optional).toBeUndefined();
    expect(apiKeyValuesComplete(submittable, { apiKey: 'tok' })).toBe(false);
    expect(apiKeyValuesComplete(submittable, { apiUser: 'you@org.org', apiKey: 'tok' })).toBe(true);
    expect(apiKeyConnectPayload(submittable, { apiUser: ' you@org.org ', apiKey: 'tok' })).toEqual({
      apiUser: 'you@org.org',
      apiKey: 'tok',
    });
  });

  it('emits both Neon fields and omits blank optional Basic Auth apiUser', () => {
    const spec = apiKeySpecFor('neoncrm')!;
    expect(apiKeyConnectPayload(spec, { orgId: 'acme', apiKey: 'k' })).toEqual({
      orgId: 'acme',
      apiKey: 'k',
    });
    const dbx = apiKeySpecFor('donorbox')!;
    expect(apiKeyValuesComplete(dbx, { apiKey: 'dbx_1' })).toBe(true);
    expect(apiKeyConnectPayload(dbx, { apiKey: 'dbx_1', apiUser: ' ' })).toEqual({
      apiKey: 'dbx_1',
    });
    expect(apiKeyConnectPayload(dbx, { apiKey: 'dbx_1', apiUser: ' a@b.org ' })).toEqual({
      apiUser: 'a@b.org',
      apiKey: 'dbx_1',
    });
  });
});
