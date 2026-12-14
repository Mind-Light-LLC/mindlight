import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import CustomSelect from '@components/ui/CustomSelect';
import {
  createDonationSoftCredit,
  deleteDonationSoftCredit,
  type DonationSoftCredit,
  type DonorHouseholdMember,
} from '@api';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { money, shortDate, softCreditLine } from './householdCopy';
import { CREDIT_REASONS, type HouseholdDonor } from './householdModel';

/**
 * Soft credits for the people in one household.
 *
 * A soft credit records that a person deserves relationship credit for a gift
 * somebody else is recorded as giving: an employer match, a donor-advised fund,
 * a family foundation. It writes one row next to the gift. It does not touch the
 * gift, the donor of record, or any financial total, and the sentence saying so
 * is rendered in the surface rather than left to a tooltip.
 *
 * The gift picker searches every recorded gift on purpose, because the whole
 * point of a soft credit is to reach a gift this household did not give. The
 * count line states how many of the org's gifts the current filter is showing,
 * so a narrowed list never reads as the whole set.
 */

export interface SoftCreditGift {
  id: string;
  amount: number;
  date: string | null;
  donorName: string;
}

export interface SoftCreditSectionProps {
  nonprofitId: string;
  members: DonorHouseholdMember[];
  donorsByKey: Map<string, HouseholdDonor>;
  credits: DonationSoftCredit[];
  gifts: SoftCreditGift[];
  onChanged: () => Promise<void> | void;
  onError: (message: string) => void;
}

const MAX_GIFT_OPTIONS = 40;

export function SoftCreditSection({
  nonprofitId,
  members,
  donorsByKey,
  credits,
  gifts,
  onChanged,
  onError,
}: SoftCreditSectionProps): JSX.Element {
  const [giftQuery, setGiftQuery] = useState('');
  const [giftId, setGiftId] = useState('');
  const [donorKey, setDonorKey] = useState('');
  const [reason, setReason] = useState<string>('matching_gift');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);

  const giftsById = useMemo(() => new Map(gifts.map((g) => [g.id, g])), [gifts]);

  const matchingGifts = useMemo(() => {
    const q = giftQuery.trim().toLowerCase();
    return q ? gifts.filter((g) => g.donorName.toLowerCase().includes(q)) : gifts;
  }, [gifts, giftQuery]);

  const giftOptions = useMemo(
    () =>
      matchingGifts.slice(0, MAX_GIFT_OPTIONS).map((g) => ({
        value: g.id,
        label: `${shortDate(g.date) ?? 'no date'} · ${g.donorName || 'Anonymous'} · ${money(g.amount)}`,
      })),
    [matchingGifts],
  );

  const memberOptions = useMemo(
    () =>
      members.map((m) => ({
        value: m.donor_key,
        label: donorsByKey.get(m.donor_key)?.name || m.donor_key,
      })),
    [members, donorsByKey],
  );

  const canAdd = Boolean(giftId && donorKey) && !busy;

  const submit = async () => {
    setBusy(true);
    const parsed = amount.trim() ? Number(amount) : null;
    if (parsed != null && !Number.isFinite(parsed)) {
      onError('That credited amount is not a number.');
      setBusy(false);
      return;
    }
    const { error } = await createDonationSoftCredit({
      nonprofit_id: nonprofitId,
      donation_id: giftId,
      donor_key: donorKey,
      amount: parsed,
      credit_reason: reason,
    });
    if (error) onError(error.message);
    else {
      setGiftId('');
      setAmount('');
      await onChanged();
    }
    setBusy(false);
  };

  const fieldStyle: React.CSSProperties = {
    padding: '0.4rem 0.55rem',
    border: `1px solid ${T.borderSubtle}`,
    borderRadius: radius.md,
    background: T.bgSurface,
    color: T.ink,
    fontFamily: 'inherit',
    fontSize: '0.76rem',
    fontWeight: 600,
    width: '100%',
  };

  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
      <h4
        style={{
          margin: 0,
          fontSize: typography.xs,
          fontWeight: typography.bold,
          textTransform: 'uppercase',
          letterSpacing: typography.wide,
          color: T.muted,
        }}
      >
        Soft credits
      </h4>
      <p
        style={{
          margin: 0,
          fontSize: '0.74rem',
          fontWeight: 600,
          color: T.muted,
          lineHeight: 1.45,
        }}
      >
        A soft credit is attribution. It records who earned the relationship, and it never changes
        the recorded gift, the donor of record, or any financial total.
      </p>

      {credits.length === 0 && (
        <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 600, color: T.muted }}>
          No soft credits recorded for this household.
        </p>
      )}

      {credits.map((credit) => {
        const gift = giftsById.get(credit.donation_id) ?? null;
        const creditedTo = donorsByKey.get(credit.donor_key)?.name || credit.donor_key;
        return (
          <div
            key={credit.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.45rem 0.6rem',
              border: `1px solid ${T.borderSubtle}`,
              borderRadius: radius.md,
              background: T.card,
            }}
          >
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: T.ink }}
              >
                {creditedTo}
              </span>
              <span
                style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: T.muted }}
              >
                {softCreditLine(credit, gift?.amount ?? null)}
                {gift
                  ? ` · gift recorded to ${gift.donorName || 'Anonymous'}${shortDate(gift.date) ? ` on ${shortDate(gift.date)}` : ''}`
                  : ' · the credited gift is not in the loaded set'}
              </span>
            </span>
            <button
              type="button"
              disabled={busy}
              aria-label={`Remove the soft credit for ${creditedTo}`}
              onClick={async () => {
                setBusy(true);
                const { error } = await deleteDonationSoftCredit(credit.id);
                if (error) onError(error.message);
                else await onChanged();
                setBusy(false);
              }}
              style={{
                display: 'inline-flex',
                width: '24px',
                height: '24px',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
                border: 'none',
                borderRadius: radius.md,
                cursor: busy ? 'not-allowed' : 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={13} color={T.muted} />
            </button>
          </div>
        );
      })}

      {memberOptions.length === 0 ? (
        <p style={{ margin: 0, fontSize: '0.74rem', fontWeight: 600, color: T.muted }}>
          Add someone to this household before crediting them.
        </p>
      ) : (
        <div
          style={{
            display: 'grid',
            gap: '0.35rem',
            padding: '0.55rem',
            border: `1px dashed ${T.borderStrong}`,
            borderRadius: radius.md,
          }}
        >
          <input
            type="text"
            value={giftQuery}
            onChange={(e) => setGiftQuery(e.target.value)}
            placeholder="Filter gifts by the donor of record"
            aria-label="Filter gifts by the donor of record"
            style={fieldStyle}
          />
          <span style={{ fontSize: '0.68rem', fontWeight: 600, color: T.muted }}>
            {`Showing ${giftOptions.length} of ${gifts.length} recorded gifts`}
            {matchingGifts.length > MAX_GIFT_OPTIONS ? '. Filter to narrow the list.' : ''}
          </span>
          <CustomSelect
            value={giftId}
            options={giftOptions}
            placeholder="Which gift?"
            aria-label="Gift to soft credit"
            onChange={(e) => setGiftId(e.target.value)}
            style={fieldStyle}
          />
          <CustomSelect
            value={donorKey}
            options={memberOptions}
            placeholder="Who gets the credit?"
            aria-label="Person receiving the soft credit"
            onChange={(e) => setDonorKey(e.target.value)}
            style={fieldStyle}
          />
          <CustomSelect
            value={reason}
            options={CREDIT_REASONS.map((r) => ({ value: r.value, label: r.label }))}
            aria-label="Reason for the soft credit"
            onChange={(e) => setReason(e.target.value)}
            style={fieldStyle}
          />
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount credited (leave blank for the whole gift)"
            aria-label="Amount credited"
            style={fieldStyle}
          />
          <button
            type="button"
            disabled={!canAdd}
            onClick={submit}
            style={{
              justifySelf: 'start',
              padding: '0.35rem 0.75rem',
              background: 'transparent',
              border: `1px solid ${T.borderStrong}`,
              borderRadius: radius.pill,
              color: canAdd ? T.accent : T.faint,
              fontFamily: 'inherit',
              fontSize: '0.74rem',
              fontWeight: typography.bold,
              cursor: canAdd ? 'pointer' : 'not-allowed',
            }}
          >
            {busy ? 'Saving…' : 'Add soft credit'}
          </button>
        </div>
      )}
    </section>
  );
}

export default SoftCreditSection;
