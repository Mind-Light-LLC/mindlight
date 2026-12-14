import { describe, expect, it } from 'vitest';
import { readGivingOrgInfo } from './givingModel';
import {
  PLATFORM_REPLY_TO,
  VERIFIED_SENDER_ADDRESS,
  describeConfirmationState,
  readReceiptPosture,
} from './receiptPosture';

const COMPLETE_ORG = {
  id: 'np-1',
  name: 'River Valley Food Bank',
  ein: '12-3456789',
  mailing_address: '123 Main St, Oakland, CA 94607',
  contact_email: 'hello@rivervalley.org',
  irs_subsection: '03',
  stripe_account_id: 'acct_123',
  charges_enabled: true,
  allow_donations: true,
};

const posture = (overrides: Record<string, unknown> = {}) =>
  readReceiptPosture(readGivingOrgInfo({ ...COMPLETE_ORG, ...overrides }));

describe('readReceiptPosture', () => {
  it('reports every acknowledgment field on file for a complete org', () => {
    const result = posture();
    expect(result.acknowledgmentReady).toBe(true);
    expect(result.missing).toEqual([]);
    expect(result.requirements.map((r) => r.value)).toEqual([
      'River Valley Food Bank',
      '12-3456789',
      '123 Main St, Oakland, CA 94607',
    ]);
  });

  it('names each missing field rather than reporting a bare count', () => {
    const result = posture({ ein: null, mailing_address: null, city: null });
    expect(result.acknowledgmentReady).toBe(false);
    expect(result.missing.map((r) => r.key)).toEqual(['ein', 'mailing-address']);
    expect(result.missing.every((r) => r.missingConsequence.length > 0)).toBe(true);
  });

  it('treats a blank EIN string as not on file', () => {
    expect(posture({ ein: '   ' }).missing.map((r) => r.key)).toEqual(['ein']);
  });

  // The From ADDRESS is locked to the verified domain in the Edge sender; only
  // the display-name varies. A posture that showed the org's own address here
  // would describe mail the platform cannot actually send.
  it('shows the org name as the sender but never as the sending address', () => {
    const result = posture();
    expect(result.senderName).toBe('River Valley Food Bank');
    expect(result.senderAddress).toBe(VERIFIED_SENDER_ADDRESS);
    expect(result.replyTo).toBe(PLATFORM_REPLY_TO);
  });

  it('falls back to the brand sender name when the org record has no name', () => {
    expect(posture({ name: null }).senderName).toBe('Mind Light');
  });

  describe('confirmationState', () => {
    it('is sending when payouts are live and donations are on', () => {
      expect(posture().confirmationState).toBe('sending');
    });

    it('is paused when payouts are live but donations are switched off', () => {
      expect(posture({ allow_donations: false }).confirmationState).toBe('paused');
    });

    it('is payouts-missing when charges are not enabled', () => {
      expect(posture({ charges_enabled: false }).confirmationState).toBe('payouts-missing');
    });

    it('never claims mail is sending without a connected Stripe account', () => {
      expect(posture({ stripe_account_id: null }).confirmationState).toBe('payouts-missing');
    });
  });

  describe('isConfirmed501c3', () => {
    it('is true for the padded and unpadded charitable subsection', () => {
      expect(posture({ irs_subsection: '03' }).isConfirmed501c3).toBe(true);
      expect(posture({ irs_subsection: '3' }).isConfirmed501c3).toBe(true);
    });

    it('is false for another subsection or an unclassified org', () => {
      expect(posture({ irs_subsection: '04' }).isConfirmed501c3).toBe(false);
      expect(posture({ irs_subsection: null }).isConfirmed501c3).toBe(false);
    });
  });
});

describe('readGivingOrgInfo address composition', () => {
  it('prefers the single mailing_address field', () => {
    const info = readGivingOrgInfo({ ...COMPLETE_ORG, city: 'Fremont', state: 'CA' });
    expect(info.mailingAddress).toBe('123 Main St, Oakland, CA 94607');
  });

  it('composes city, state and postal code when there is no mailing address', () => {
    const info = readGivingOrgInfo({
      mailing_address: null,
      city: 'Oakland',
      state: 'CA',
      postal_code: '94607',
    });
    expect(info.mailingAddress).toBe('Oakland, CA 94607');
  });

  // A city on its own is not an address of record, and reporting it as one is
  // exactly the false-green this panel exists to prevent.
  it('refuses to call a bare city an address on file', () => {
    expect(readGivingOrgInfo({ city: 'Oakland' }).mailingAddress).toBeNull();
  });
});

describe('describeConfirmationState', () => {
  it('gives a distinct sentence for every state', () => {
    const sentences = (['sending', 'paused', 'payouts-missing'] as const).map(
      describeConfirmationState,
    );
    expect(new Set(sentences).size).toBe(3);
    expect(sentences.every((s) => s.endsWith('.'))).toBe(true);
  });
});
