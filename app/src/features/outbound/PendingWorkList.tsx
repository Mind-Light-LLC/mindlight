import React, { useCallback, useEffect, useState } from 'react';
import { outboundApprovalApi, type PendingConfirmation, type PendingThanks } from '@api';

const FONT = "'Manrope', sans-serif";
const ACCENT = 'var(--ml-accent-gold, #D4AF37)';

const ROW_STYLE: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '1rem',
  padding: '0.6rem 0',
  borderBottom: '1px solid var(--border-color, rgba(128,128,128,0.15))',
  fontFamily: FONT,
  fontSize: '0.9rem',
};

const DRAFT_BUTTON: React.CSSProperties = {
  fontFamily: FONT,
  fontWeight: 700,
  fontSize: '0.8rem',
  padding: '0.35rem 0.8rem',
  borderRadius: '999px',
  border: `1px solid ${ACCENT}`,
  background: 'transparent',
  color: ACCENT,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
};

function giftLabel(gift: PendingThanks): string {
  const who = gift.donorName ?? 'A donor';
  if (gift.amount === null) return who;
  const amount = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: gift.currency || 'USD',
  }).format(gift.amount);
  const suffix = (gift.currency || 'USD').toUpperCase() === 'USD' ? '' : ` ${gift.currency}`;
  return `${who}, ${amount}${suffix}`;
}

export interface PendingWorkListProps {
  nonprofitId: string;
  /** Called after a draft is staged so the approval queue can refresh. */
  onStaged: () => void;
}

/**
 * The gifts and signups still owed a note. This is what turns the thank-you
 * trail from a checkbox into a message: every row here is a real, unthanked
 * gift or an unconfirmed signup, and drafting one composes a note grounded in
 * that row and drops it in the approval queue for a human.
 *
 * Nothing here sends. Drafting stages; a named human still approves.
 */
const PendingWorkList = ({ nonprofitId, onStaged }: PendingWorkListProps) => {
  const [gifts, setGifts] = useState<PendingThanks[]>([]);
  const [signups, setSignups] = useState<PendingConfirmation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { data, error: loadError } = await outboundApprovalApi.listPendingWork(nonprofitId);
    setLoaded(true);
    if (loadError) {
      setError('Could not load what is owed a note.');
      return;
    }
    const payload = (data ?? {}) as { gifts?: PendingThanks[]; signups?: PendingConfirmation[] };
    setError(null);
    setGifts(payload.gifts ?? []);
    setSignups(payload.signups ?? []);
  }, [nonprofitId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const draft = async (kind: 'gift' | 'signup', id: string) => {
    setBusyId(id);
    setError(null);
    const { error: stageError } =
      kind === 'gift'
        ? await outboundApprovalApi.stageThankYou({ nonprofitId, donationId: id })
        : await outboundApprovalApi.stageVolunteerConfirmation({ nonprofitId, signupId: id });
    setBusyId(null);
    if (stageError) {
      setError(typeof stageError === 'string' ? stageError : 'Could not draft that note.');
      return;
    }
    await refresh();
    onStaged();
  };

  if (!loaded) return null;
  if (gifts.length === 0 && signups.length === 0) return null;

  return (
    <section style={{ fontFamily: FONT, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--text-primary, #1a1a1a)' }}>
        Owed a note
      </h3>

      {error && (
        <div role="alert" style={{ color: 'var(--text-danger, #b91c1c)', fontSize: '0.85rem' }}>
          {error}
        </div>
      )}

      {gifts.map((gift) => (
        <div
          key={gift.donationId}
          style={ROW_STYLE}
          data-testid={`pending-gift-${gift.donationId}`}
        >
          <span style={{ color: 'var(--text-primary, #1a1a1a)' }}>{giftLabel(gift)}</span>
          <button
            type="button"
            style={DRAFT_BUTTON}
            disabled={busyId !== null}
            onClick={() => void draft('gift', gift.donationId)}
          >
            {busyId === gift.donationId ? 'Drafting...' : 'Draft thank-you'}
          </button>
        </div>
      ))}

      {signups.map((signup) => (
        <div
          key={signup.signupId}
          style={ROW_STYLE}
          data-testid={`pending-signup-${signup.signupId}`}
        >
          <span style={{ color: 'var(--text-primary, #1a1a1a)' }}>
            {signup.volunteerName ?? 'A volunteer'} for {signup.opportunityTitle}
          </span>
          <button
            type="button"
            style={DRAFT_BUTTON}
            disabled={busyId !== null}
            onClick={() => void draft('signup', signup.signupId)}
          >
            {busyId === signup.signupId ? 'Drafting...' : 'Draft confirmation'}
          </button>
        </div>
      ))}
    </section>
  );
};

export default PendingWorkList;
