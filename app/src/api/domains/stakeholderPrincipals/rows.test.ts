import { describe, expect, it, vi } from 'vitest';

vi.mock('../../client', () => ({ api: { supabase: {} } }));

import {
  caughtError,
  currentUserId,
  isInviteRelationshipKind,
  isMissingSchemaObjectError,
  mapGrant,
  mapInvite,
  mapMembership,
  mapPrincipal,
  mapRows,
  normalizeDomain,
  normalizeEin,
  normalizeJurisdictionCode,
  toError,
  type StakeholderClient,
} from './rows';

const TS = '2026-12-05T00:00:00Z';

describe('stakeholderPrincipals rows', () => {
  it('maps valid rows, defaults pre-migration shadow fields gracefully, and filters bad rows', () => {
    const legacyPrincipal = {
      id: 'p-1',
      principal_kind: 'board',
      display_name: 'Board Seat',
      slug: null,
      linked_nonprofit_id: null,
      ein: null,
      domain: null,
      metadata: { seat: 'treasurer' },
      created_by: 'u-1',
      created_at: TS,
      updated_at: TS,
    };
    const mappedLegacy = mapPrincipal(legacyPrincipal);
    expect(mappedLegacy?.principalKind).toBe('board');
    expect(mappedLegacy?.verificationTier).toBe('claimed_unverified');
    expect(mappedLegacy?.legalName).toBeNull();
    expect(mappedLegacy?.jurisdictionCode).toBe('US-CA');
    expect(mappedLegacy?.vettingSnapshot).toEqual({});

    const shadowPrincipal = {
      ...legacyPrincipal,
      id: 'p-shadow',
      principal_kind: 'foundation',
      display_name: 'Civic Foundation',
      legal_name: 'Civic Foundation Inc.',
      jurisdiction_code: 'US-FED',
      verification_tier: 'unclaimed_shadow',
      vetting_snapshot: { irs_990_pf: true },
    };
    const mappedShadow = mapPrincipal(shadowPrincipal);
    expect(mappedShadow?.verificationTier).toBe('unclaimed_shadow');
    expect(mappedShadow?.legalName).toBe('Civic Foundation Inc.');
    expect(mappedShadow?.jurisdictionCode).toBe('US-FED');
    expect(mappedShadow?.vettingSnapshot).toEqual({ irs_990_pf: true });

    expect(mapPrincipal({ ...legacyPrincipal, principal_kind: 'bogus' })).toBeNull();
    expect(mapPrincipal(null)).toBeNull();

    const mem = mapMembership({
      id: 'm-1',
      principal_id: 'p-1',
      user_id: 'u-1',
      role_tier: 'owner',
      title: 'Treasurer',
      is_default: true,
      status: 'active',
      created_at: TS,
      principal: legacyPrincipal,
    });
    expect(mem?.principal?.id).toBe('p-1');
    expect(
      mapMembership({
        id: 'm-2',
        principal_id: 'p-other',
        user_id: 'u-1',
        role_tier: 'owner',
        status: 'active',
        principal: legacyPrincipal,
      })?.principal,
    ).toBeNull();

    expect(
      mapGrant({
        id: 'g-1',
        grantor_nonprofit_id: 'np-1',
        grantee_principal_id: 'p-1',
        relationship_kind: 'board_fiduciary',
        granted_scopes: ['finance:read', 42],
        status: 'active',
        expires_at: null,
        created_by: 'u-1',
        created_at: TS,
      })?.grantedScopes,
    ).toEqual(['finance:read']);
    expect(mapGrant({ id: 'g-bad' })).toBeNull();

    expect(
      mapInvite({
        id: 'i-1',
        token_hash: 'a'.repeat(64),
        issuer_nonprofit_id: 'np-1',
        issuer_principal_id: null,
        target_principal_kind: 'board',
        relationship_kind: 'board_fiduciary',
        granted_scopes: ['finance:read'],
        invited_email: null,
        accepted_by: null,
        accepted_principal_id: null,
        accepted_at: null,
        expires_at: TS,
        created_at: TS,
      })?.targetPrincipalKind,
    ).toBe('board');

    expect(mapRows([legacyPrincipal, { bad: true }], mapPrincipal)).toHaveLength(1);
    expect(mapRows(null, mapPrincipal)).toBeNull();
    expect(isInviteRelationshipKind('principal_membership')).toBe(true);
    expect(isInviteRelationshipKind('invalid')).toBe(false);
  });

  it('normalizes EIN, domain, jurisdictionCode, and missing-schema errors', () => {
    expect(normalizeEin(null)).toEqual({ value: null, valid: true });
    expect(normalizeEin(' 943910422 ')).toEqual({ value: '94-3910422', valid: true });
    expect(normalizeEin('94-3910422')).toEqual({ value: '94-3910422', valid: true });
    expect(normalizeEin('bad-ein')).toEqual({ value: null, valid: false });

    expect(normalizeDomain(undefined)).toEqual({ value: null, valid: true });
    expect(normalizeDomain(' https://www.FordFoundation.ORG/grants?x=1 ')).toEqual({
      value: 'fordfoundation.org',
      valid: true,
    });
    expect(normalizeDomain('not a domain')).toEqual({ value: null, valid: false });

    expect(normalizeJurisdictionCode(undefined)).toEqual({ value: 'US-CA', valid: true });
    expect(normalizeJurisdictionCode(' US-FED ')).toEqual({ value: 'US-FED', valid: true });
    expect(normalizeJurisdictionCode('X')).toEqual({ value: 'US-CA', valid: false });

    expect(isMissingSchemaObjectError({ code: '42703' })).toBe(true);
    expect(isMissingSchemaObjectError({ code: 'PGRST202' })).toBe(true);
    expect(isMissingSchemaObjectError({ message: 'column verification_tier does not exist' })).toBe(
      true,
    );
    expect(isMissingSchemaObjectError({ code: '42501', message: 'permission denied' })).toBe(false);
  });

  it('normalizes errors and currentUserId auth checks', async () => {
    expect(toError({ message: ' boom ' }, 'fallback').message).toBe('boom');
    expect(toError(null, 'fallback').message).toBe('fallback');
    expect(caughtError(new Error('real'), 'fallback').message).toBe('real');
    expect(caughtError('raw', 'fallback').message).toBe('fallback');

    const okClient = {
      auth: { getUser: async () => ({ data: { user: { id: 'u-9' } }, error: null }) },
    } as unknown as StakeholderClient;
    expect(await currentUserId(okClient)).toEqual({ data: 'u-9', error: null });

    const outClient = {
      auth: { getUser: async () => ({ data: { user: null }, error: null }) },
    } as unknown as StakeholderClient;
    expect((await currentUserId(outClient)).error?.message).toBe('Sign in to continue');
  });
});
