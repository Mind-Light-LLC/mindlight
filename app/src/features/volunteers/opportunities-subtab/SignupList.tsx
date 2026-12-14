import { useState, useEffect, useCallback } from 'react';
import { Users, Loader2, Check, X, RotateCcw } from 'lucide-react';
import {
  volunteerSignupsApi,
  signupPersonName,
  type VolunteerSignupWithPerson,
  type VolunteerSignupStatus,
} from '@api/domains/volunteerSignups';
import { FONT } from './constants';

/**
 * Who committed to one opportunity, inside the workspace.
 *
 * This ships BEFORE anyone can sign up from a phone, and that order is
 * deliberate. A nonprofit will not trust a channel whose results they cannot
 * see, so the place the signups land exists first and is visibly empty rather
 * than arriving at the same moment as strangers.
 *
 * `volunteers_filled` is never written here. A trigger recomputes it from the
 * rows, so marking someone attended updates the count as a consequence rather
 * than as a second write that could disagree.
 */

const STATUS_LABEL: Record<VolunteerSignupStatus, string> = {
  committed: 'Coming',
  attended: 'Attended',
  no_show: 'Did not come',
  withdrawn: 'Withdrew',
};

// Semantic tokens only. Literals here were the 14 design:gate violations on the
// first pass, and the ink rules were right to fire: #6e6e78 contrasts 3.7:1 on
// the evening ground, under the 4.5:1 floor. Reading from var() means the chip
// stays legible when the workspace switches scene.
const STATUS_STYLE: Record<VolunteerSignupStatus, { bg: string; fg: string }> = {
  committed: {
    bg: 'var(--ml-color-accent-gold-soft)',
    fg: 'var(--ml-color-accent-gold-ink)',
  },
  attended: { bg: 'var(--ml-color-success-soft, transparent)', fg: 'var(--ml-color-success-ink)' },
  no_show: { bg: 'var(--ml-color-bg-muted)', fg: 'var(--ml-color-text-muted)' },
  withdrawn: { bg: 'var(--ml-color-bg-muted)', fg: 'var(--ml-color-text-muted)' },
};

interface SignupListProps {
  opportunityId: string;
  /** Bubble the recomputed count up so the parent card can refresh its capacity. */
  onCountChange?: (occupying: number) => void;
}

export function SignupList({ opportunityId, onCountChange }: SignupListProps) {
  const [signups, setSignups] = useState<VolunteerSignupWithPerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!opportunityId) return;
    setLoading(true);
    // @api never throws, so a bare await reports success on a rejected read.
    // Destructure the error every time.
    const { data, error } = await volunteerSignupsApi.listForOpportunity(opportunityId);
    if (error) {
      setFailed('Could not load signups.');
      setSignups([]);
    } else {
      setFailed(null);
      setSignups(data);
      onCountChange?.(
        data.filter((s) => s.status === 'committed' || s.status === 'attended').length,
      );
    }
    setLoading(false);
  }, [opportunityId, onCountChange]);

  useEffect(() => {
    void load();
  }, [load]);

  const mark = async (signup: VolunteerSignupWithPerson, status: VolunteerSignupStatus) => {
    setBusyId(signup.id);
    const { error } = await volunteerSignupsApi.setStatus(signup.id, status);
    setBusyId(null);
    if (error) {
      setFailed('That did not save. Try again.');
      return;
    }
    await load();
  };

  if (loading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '14px 0',
          color: 'var(--ml-color-text-muted)',
        }}
      >
        <Loader2 size={15} className="animate-spin" />
        <span style={{ fontFamily: FONT, fontSize: 13 }}>Loading signups</span>
      </div>
    );
  }

  if (failed) {
    return (
      <div style={{ padding: '14px 0' }}>
        <p
          style={{ fontFamily: FONT, fontSize: 13, color: 'var(--ml-color-danger-ink)', margin: 0 }}
        >
          {failed}
        </p>
        <button
          type="button"
          onClick={() => void load()}
          style={{
            marginTop: 8,
            fontFamily: FONT,
            fontSize: 13,
            fontWeight: 600,
            border: '1px solid var(--ml-color-border-subtle)',
            background: 'transparent',
            borderRadius: 8,
            padding: '6px 12px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <RotateCcw size={13} /> Try again
        </button>
      </div>
    );
  }

  if (signups.length === 0) {
    return (
      <div style={{ padding: '16px 0', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <Users
          size={16}
          style={{ color: 'var(--ml-color-text-muted)', marginTop: 2, flexShrink: 0 }}
        />
        <div>
          <p style={{ fontFamily: FONT, fontSize: 13.5, fontWeight: 600, margin: 0 }}>
            Nobody has signed up yet
          </p>
          <p
            style={{
              fontFamily: FONT,
              fontSize: 13,
              color: 'var(--ml-color-text-muted)',
              margin: '3px 0 0',
            }}
          >
            When someone commits to this shift they appear here, and the count on the card updates
            on its own.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '4px 0 8px' }}>
      {signups.map((signup) => {
        const style = STATUS_STYLE[signup.status];
        const isBusy = busyId === signup.id;
        return (
          <div
            key={signup.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '9px 0',
              borderBottom: '1px solid var(--ml-color-border-subtle)',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <p
                style={{
                  fontFamily: FONT,
                  fontSize: 13.5,
                  fontWeight: 600,
                  margin: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {signupPersonName(signup)}
              </p>
              {signup.note ? (
                <p
                  style={{
                    fontFamily: FONT,
                    fontSize: 12.5,
                    color: 'var(--ml-color-text-muted)',
                    margin: '2px 0 0',
                  }}
                >
                  {signup.note}
                </p>
              ) : null}
            </div>

            <span
              style={{
                fontFamily: FONT,
                fontSize: 11.5,
                fontWeight: 650,
                padding: '3px 9px',
                borderRadius: 999,
                background: style.bg,
                color: style.fg,
                flexShrink: 0,
              }}
            >
              {STATUS_LABEL[signup.status]}
            </span>

            {signup.status === 'committed' ? (
              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void mark(signup, 'attended')}
                  title="Mark attended"
                  aria-label={`Mark ${signupPersonName(signup)} attended`}
                  style={iconButton}
                >
                  {isBusy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void mark(signup, 'no_show')}
                  title="Mark did not come"
                  aria-label={`Mark ${signupPersonName(signup)} as not arrived`}
                  style={iconButton}
                >
                  <X size={13} />
                </button>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

const iconButton: React.CSSProperties = {
  width: 26,
  height: 26,
  display: 'grid',
  placeItems: 'center',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'transparent',
  borderRadius: 7,
  cursor: 'pointer',
  color: 'var(--ml-color-text-primary)',
};
