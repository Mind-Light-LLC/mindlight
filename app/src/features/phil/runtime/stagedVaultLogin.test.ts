import { describe, expect, it } from 'vitest';
import {
  parseConnectStackParam,
  parseStagedVaultLogin,
  resolveVaultConnectorSlug,
} from './stagedVaultLogin';

describe('stagedVaultLogin deep link and stack parser', () => {
  it('parses multi-tool ?connectStack= URLs with explicit and default custody modes', () => {
    const parsed = parseStagedVaultLogin(
      null,
      'Tap to connect your stack: https://mindlight.studio/dashboard?connectStack=quickbooks:mirrored,salesforce:adopted,monday:adopted,submittable:adopted.',
    );

    expect(parsed).toEqual({
      kind: 'platform_vault_login',
      providerKey: 'quickbooks',
      providerName: 'QuickBooks',
      domain: 'qbo.intuit.com',
      syncSummary: null,
      custody: 'mirrored',
      stackItems: [
        {
          providerKey: 'quickbooks',
          providerName: 'QuickBooks',
          domain: 'qbo.intuit.com',
          custody: 'mirrored',
        },
        {
          providerKey: 'salesforce',
          providerName: 'Salesforce',
          domain: 'salesforce.com',
          custody: 'adopted',
        },
        {
          providerKey: 'monday',
          providerName: 'Monday.com',
          domain: 'monday.com',
          custody: 'adopted',
        },
        {
          providerKey: 'submittable',
          providerName: 'Submittable',
          domain: 'submittable.com',
          custody: 'adopted',
        },
      ],
    });
  });

  it('parses single-provider ?vaultConnect=...&custody=mirrored|adopted URLs', () => {
    expect(
      parseStagedVaultLogin(
        null,
        'https://mindlight.studio/dashboard?vaultConnect=quickbooks&domain=qbo.intuit.com&name=QuickBooks&custody=mirrored',
      ),
    ).toEqual({
      kind: 'platform_vault_login',
      providerKey: 'quickbooks',
      providerName: 'QuickBooks',
      domain: 'qbo.intuit.com',
      syncSummary: null,
      custody: 'mirrored',
    });

    expect(
      parseStagedVaultLogin(
        null,
        'https://mindlight.studio/dashboard?vaultConnect=bloomerang&domain=bloomerang.co&name=Bloomerang&custody=adopted',
      ),
    ).toEqual({
      kind: 'platform_vault_login',
      providerKey: 'bloomerang',
      providerName: 'Bloomerang',
      domain: 'bloomerang.co',
      syncSummary: null,
      custody: 'adopted',
    });
  });

  it('parses structured platform_connect_stack draftActions and rejects invalid tokens', () => {
    const draft = parseStagedVaultLogin({
      kind: 'platform_connect_stack',
      syncSummary: 'Ready to port',
      stackItems: [
        { providerKey: 'plaid', custody: 'mirrored' },
        { providerKey: 'lgl', custody: 'adopted' },
      ],
    });

    expect(draft?.stackItems).toEqual([
      { providerKey: 'plaid', providerName: 'Plaid', domain: 'plaid.com', custody: 'mirrored' },
      {
        providerKey: 'littlegreenlight',
        providerName: 'Little Green Light',
        domain: 'littlegreenlight.com',
        custody: 'adopted',
      },
    ]);

    expect(parseStagedVaultLogin({ kind: 'platform_connect_stack', stackItems: [] })).toBeNull();
    expect(parseConnectStackParam('quickbooks:invalid,bad<script>:adopted')).toEqual([]);
    expect(parseConnectStackParam('plaid,bloomerang')).toEqual([
      { providerKey: 'plaid', providerName: 'Plaid', domain: 'plaid.com', custody: 'mirrored' },
      {
        providerKey: 'bloomerang',
        providerName: 'Bloomerang',
        domain: 'bloomerang.co',
        custody: 'adopted',
      },
    ]);
    expect(resolveVaultConnectorSlug('qbo')).toBe('quickbooks');
  });
});
