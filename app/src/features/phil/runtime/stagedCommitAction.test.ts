import { describe, expect, it } from 'vitest';
import {
  parseStagedCommitAction,
  describeStagedCommit,
  parseStagedVaultLogin,
  resolveVaultConnectorSlug,
} from './stagedCommitAction';

describe('parseStagedCommitAction', () => {
  it('parses a staged grant_submit draftAction to its application id', () => {
    const parsed = parseStagedCommitAction({
      kind: 'grant_submit',
      applicationId: 'app-1',
      payload: { applicationId: 'app-1', nonprofitId: 'np1', status: 'submitted' },
    });
    expect(parsed).toEqual({ kind: 'grant_submit', applicationId: 'app-1' });
  });

  it('falls back to the nested payload application id when the top-level is absent', () => {
    const parsed = parseStagedCommitAction({
      kind: 'grant_outcome',
      payload: { applicationId: 'app-9' },
    });
    expect(parsed).toEqual({ kind: 'grant_outcome', applicationId: 'app-9' });
  });

  it('does NOT read the verdict / amount out of a grant_outcome payload (human input only)', () => {
    const parsed = parseStagedCommitAction({
      kind: 'grant_outcome',
      applicationId: 'app-1',
      payload: { applicationId: 'app-1', outcome: 'funded', amountAwarded: 999999 },
    });
    // Only the identity is extracted; the money figure never leaks into the parsed action.
    expect(parsed).toEqual({ kind: 'grant_outcome', applicationId: 'app-1' });
    expect(JSON.stringify(parsed)).not.toContain('999999');
  });

  it('forwards the whole staged object as the draft for mission_seed', () => {
    const draft = {
      kind: 'mission_seed',
      nonprofitId: 'np1',
      mission: { missionStatement: { value: 'x' } },
      pillars: [],
    };
    expect(parseStagedCommitAction(draft)).toEqual({ kind: 'mission_seed', draft });
  });

  it('extracts the single-field edit + row id + citations for mission_edit', () => {
    const parsed = parseStagedCommitAction({
      kind: 'mission_edit',
      nonprofitId: 'np1',
      payload: {
        section: 'pillar',
        rowId: 'pillar-7',
        field: 'name',
        newValue: 'Youth literacy',
        rationale: 'Board decision.',
      },
      citations: [{ kind: 'user', sessionId: 's', messageId: 'm' }],
    });
    expect(parsed).toEqual({
      kind: 'mission_edit',
      section: 'pillar',
      entityId: 'pillar-7',
      field: 'name',
      newValue: 'Youth literacy',
      rationale: 'Board decision.',
      citations: [{ kind: 'user', sessionId: 's', messageId: 'm' }],
    });
  });

  it('leaves entityId null for a mission-level edit (no addressed row needed)', () => {
    const parsed = parseStagedCommitAction({
      kind: 'mission_edit',
      payload: {
        section: 'mission',
        field: 'mission_statement',
        newValue: 'New mission.',
        rationale: 'Refined.',
      },
      citations: [],
    });
    expect(parsed).toMatchObject({ kind: 'mission_edit', section: 'mission', entityId: null });
  });

  it('fails closed on unknown kinds, non-objects, and malformed payloads', () => {
    expect(parseStagedCommitAction(null)).toBeNull();
    expect(parseStagedCommitAction('grant_submit')).toBeNull();
    expect(parseStagedCommitAction({ kind: 'delete_everything' })).toBeNull();
    expect(parseStagedCommitAction({ kind: 'grant_submit' })).toBeNull(); // no app id
    // pillar edit missing its row id cannot execute
    expect(
      parseStagedCommitAction({
        kind: 'mission_edit',
        payload: { section: 'pillar', field: 'name', newValue: 'x', rationale: 'y' },
        citations: [],
      }),
    ).toBeNull();
    // unknown section rejected
    expect(
      parseStagedCommitAction({
        kind: 'mission_edit',
        payload: { section: 'budget', field: 'x', newValue: 'y', rationale: 'z' },
        citations: [],
      }),
    ).toBeNull();
  });
});

describe('describeStagedCommit', () => {
  it('gives an honest, non-fabricated summary per kind', () => {
    expect(
      describeStagedCommit({ kind: 'grant_submit', applicationId: 'a' }).approveLabel,
    ).toContain('submit');
    expect(describeStagedCommit({ kind: 'grant_outcome', applicationId: 'a' }).summary).toContain(
      'never books income',
    );
    expect(
      describeStagedCommit({
        kind: 'mission_edit',
        section: 'pillar',
        entityId: 'p1',
        field: 'name',
        newValue: 'v',
        rationale: 'r',
        citations: [],
      }).summary,
    ).toContain('name');
  });
});

describe('parseStagedVaultLogin and resolveVaultConnectorSlug', () => {
  it('parses optional authKind and destinationTab while keeping backward-compatible shape when omitted', () => {
    const minimal = parseStagedVaultLogin({
      kind: 'platform_vault_login',
      providerKey: 'submittable',
      providerName: 'Submittable',
      domain: 'submittable.com',
      syncSummary: 'Opens a secure form',
    });
    expect(minimal).toEqual({
      kind: 'platform_vault_login',
      providerKey: 'submittable',
      providerName: 'Submittable',
      domain: 'submittable.com',
      syncSummary: 'Opens a secure form',
    });
    expect('authKind' in (minimal ?? {})).toBe(false);

    const oauth = parseStagedVaultLogin({
      kind: 'platform_vault_login',
      providerKey: 'Salesforce',
      providerName: 'Salesforce',
      domain: 'Salesforce.com',
      syncSummary: 'Read-only OAuth consent · nothing imports until you approve',
      authKind: 'oauth',
      destinationTab: 'donors',
    });
    expect(oauth).toEqual({
      kind: 'platform_vault_login',
      providerKey: 'salesforce',
      providerName: 'Salesforce',
      domain: 'salesforce.com',
      syncSummary: 'Read-only OAuth consent · nothing imports until you approve',
      authKind: 'oauth',
      destinationTab: 'donors',
    });

    const invalidExtras = parseStagedVaultLogin({
      kind: 'platform_vault_login',
      providerKey: 'plaid',
      providerName: 'Plaid',
      domain: 'plaid.com',
      syncSummary: null,
      authKind: 'unknown_kind',
      destinationTab: 'admin',
    });
    expect(invalidExtras).toEqual({
      kind: 'platform_vault_login',
      providerKey: 'plaid',
      providerName: 'Plaid',
      domain: 'plaid.com',
      syncSummary: null,
    });
  });

  it('parses ?vaultConnect= URL fallbacks with or without optional query metadata', () => {
    expect(
      parseStagedVaultLogin(
        null,
        'Connect here: https://mindlight.studio/dashboard?vaultConnect=quickbooks&domain=qbo.intuit.com&name=QuickBooks',
      ),
    ).toEqual({
      kind: 'platform_vault_login',
      providerKey: 'quickbooks',
      providerName: 'QuickBooks',
      domain: 'qbo.intuit.com',
      syncSummary: null,
    });

    expect(
      parseStagedVaultLogin(
        null,
        'https://mindlight.studio/dashboard?vaultConnect=monday&domain=monday.com&name=Monday.com&authKind=vault_credentials&destinationTab=grants&custody=adopted',
      ),
    ).toEqual({
      kind: 'platform_vault_login',
      providerKey: 'monday',
      providerName: 'Monday.com',
      domain: 'monday.com',
      syncSummary: null,
      authKind: 'vault_credentials',
      destinationTab: 'grants',
      custody: 'adopted',
    });

    const stackParsed = parseStagedVaultLogin(
      null,
      'https://mindlight.studio/dashboard?connectStack=quickbooks:mirrored,salesforce:adopted',
    );
    expect(stackParsed?.stackItems).toHaveLength(2);
    expect(stackParsed?.stackItems?.[0]?.custody).toBe('mirrored');
    expect(stackParsed?.stackItems?.[1]?.custody).toBe('adopted');
  });

  it('normalizes catalog provider keys to canonical launcher slugs', () => {
    expect(resolveVaultConnectorSlug('little_green_light')).toBe('littlegreenlight');
    expect(resolveVaultConnectorSlug('neon_crm')).toBe('neoncrm');
    expect(resolveVaultConnectorSlug('Monday.com')).toBe('monday');
    expect(resolveVaultConnectorSlug('monday')).toBe('monday');
    expect(resolveVaultConnectorSlug('salesforce')).toBe('salesforce');
    expect(resolveVaultConnectorSlug('quickbooks')).toBe('quickbooks');
    expect(resolveVaultConnectorSlug('plaid')).toBe('plaid');
    expect(resolveVaultConnectorSlug('stripe')).toBe('stripe');
  });
});
