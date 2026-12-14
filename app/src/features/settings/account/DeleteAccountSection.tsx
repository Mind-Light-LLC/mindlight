import React, { useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';

import { useAuth } from '@contexts/AuthContext';
import { accountErasureApi } from '@api';
import { SettingsGroup, SETTINGS_THEME as T } from '../shell';

const CONFIRM_WORD = 'DELETE';

type Phase = 'idle' | 'submitting' | 'started' | 'error';

const DeleteAccountSection: React.FC = () => {
  const { user, signOut } = useAuth();
  const [confirm, setConfirm] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const canSubmit = confirm.trim().toUpperCase() === CONFIRM_WORD && phase !== 'submitting';

  const onDelete = async () => {
    if (!canSubmit) return;
    setPhase('submitting');
    setErrorMsg('');
    const { error } = await accountErasureApi.requestErasure(undefined);
    if (error) {
      setPhase('error');
      setErrorMsg(error.message || 'We could not start your erasure. Please try again.');
      return;
    }
    setPhase('started');
    window.setTimeout(() => {
      void signOut();
    }, 4000);
  };

  if (phase === 'started') {
    return (
      <SettingsGroup title="Danger zone">
        <div
          style={{
            padding: '1.1rem 0',
            fontFamily: T.font,
            display: 'flex',
            gap: '0.85rem',
            alignItems: 'flex-start',
          }}
        >
          <ShieldCheck size={20} color={T.gold} strokeWidth={1.8} style={{ flexShrink: 0 }} />
          <div>
            <h3 style={{ margin: '0 0 0.35rem', fontSize: '0.95rem', color: T.ink }}>
              Your erasure has started
            </h3>
            <p style={{ margin: 0, fontSize: '0.84rem', color: T.muted, lineHeight: 1.5 }}>
              Your personal account is being removed and you will be signed out shortly.
            </p>
            <button
              type="button"
              onClick={() => void signOut()}
              style={{
                marginTop: '0.85rem',
                padding: '0.5rem 1rem',
                borderRadius: T.radiusPill,
                border: `1px solid ${T.borderStrong}`,
                background: T.card,
                color: T.ink,
                fontFamily: T.font,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              Sign out now
            </button>
          </div>
        </div>
      </SettingsGroup>
    );
  }

  return (
    <SettingsGroup title="Danger zone">
      <div
        style={{
          padding: '1.1rem 0',
          fontFamily: T.font,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
          <AlertTriangle size={16} color={T.danger} strokeWidth={2} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '0.85rem', color: T.ink }}>
            Permanently delete your account and personal profile.
          </span>
        </div>

        <div style={{ maxWidth: '380px' }}>
          <label
            htmlFor="erasure-confirm"
            style={{
              display: 'block',
              fontSize: '0.8rem',
              color: T.muted,
              marginBottom: '0.4rem',
            }}
          >
            Type <strong style={{ color: T.ink }}>{CONFIRM_WORD}</strong> to confirm
            {user?.email ? ` (${user.email})` : ''}
          </label>
          <input
            id="erasure-confirm"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="off"
            placeholder={CONFIRM_WORD}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              borderRadius: T.radiusField,
              border: `1px solid ${T.borderStrong}`,
              background: T.field,
              padding: '0.55rem 0.75rem',
              fontFamily: T.font,
              fontSize: '0.88rem',
              color: T.ink,
            }}
          />
        </div>

        {phase === 'error' && (
          <p
            role="alert"
            style={{ fontSize: '0.82rem', color: T.danger, lineHeight: 1.5, margin: 0 }}
          >
            {errorMsg}
          </p>
        )}

        <div>
          <button
            type="button"
            onClick={onDelete}
            disabled={!canSubmit}
            style={{
              padding: '0.55rem 1.15rem',
              borderRadius: T.radiusPill,
              border: `1px solid ${T.danger}`,
              background: canSubmit ? T.danger : 'transparent',
              color: canSubmit ? '#fff' : T.danger,
              opacity: canSubmit ? 1 : 0.55,
              fontFamily: T.font,
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: canSubmit ? 'pointer' : 'not-allowed',
            }}
          >
            {phase === 'submitting' ? 'Deleting...' : 'Delete my account'}
          </button>
        </div>
      </div>
    </SettingsGroup>
  );
};

export default DeleteAccountSection;
