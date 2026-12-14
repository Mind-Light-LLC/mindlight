import React, { useEffect, useState } from 'react';
import { developerApi, type DeveloperApiAccess } from '@api';
import {
  API_DOCS_URL,
  DEV_THEME,
  UPGRADE_PATH,
  buttonStyle,
  mutedText,
  pillStyle,
} from './developersStyles';
import { errorText } from './developersFormat';

const TIER_LABEL: Record<DeveloperApiAccess['planTier'], string> = {
  free: 'Free',
  plus: 'Plus',
  pro: 'Pro',
  verified: 'Verified',
};

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; access: DeveloperApiAccess };

/**
 * Access state for the REST API: the org switch and plan eligibility. It only
 * informs; the panel below stays readable whatever it says.
 */
export function DevelopersAccessHeader({ nonprofitId }: { nonprofitId: string }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setState({ status: 'loading' });
    void developerApi.getApiAccess(nonprofitId).then((result) => {
      if (!live) return;
      setState(
        result.data
          ? { status: 'ready', access: result.data }
          : { status: 'error', message: errorText(result.error, 'Could not load API access.') },
      );
    });
    return () => {
      live = false;
    };
  }, [nonprofitId, attempt]);

  return (
    <div
      aria-label="API access"
      role="group"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.5rem 0.9rem',
        padding: '0.75rem 0.9rem',
        borderRadius: 12,
        background: DEV_THEME.surface,
        fontSize: '0.76rem',
        color: DEV_THEME.ink,
      }}
    >
      {state.status === 'loading' && <span role="status">Checking API access…</span>}
      {state.status === 'error' && (
        <span role="alert">
          {state.message}{' '}
          <button type="button" style={buttonStyle} onClick={() => setAttempt((n) => n + 1)}>
            Retry access check
          </button>
        </span>
      )}
      {state.status === 'ready' && <AccessSummary access={state.access} />}
      <a
        href={API_DOCS_URL}
        target="_blank"
        rel="noreferrer"
        style={{ marginLeft: 'auto', color: DEV_THEME.ink, fontWeight: 700 }}
      >
        API docs
      </a>
    </div>
  );
}

function AccessSummary({ access }: { access: DeveloperApiAccess }) {
  return (
    <>
      <span>
        Organization switch:{' '}
        <span style={pillStyle(access.switchEnabled ? 'ok' : 'neutral')}>
          {access.switchEnabled ? 'On' : 'Off'}
        </span>
      </span>
      <span>
        Plan: <strong>{TIER_LABEL[access.planTier]}</strong>{' '}
        <span style={pillStyle(access.planEligible ? 'ok' : 'warn')}>
          {access.planEligible ? 'API included' : 'Not included'}
        </span>
      </span>
      {!access.planEligible && (
        <p style={{ ...mutedText, flexBasis: '100%' }}>
          API access comes with Plus and Pro.{' '}
          <a href={UPGRADE_PATH} style={{ color: DEV_THEME.ink, fontWeight: 700 }}>
            Upgrade your plan
          </a>
        </p>
      )}
      {access.planEligible && !access.switchEnabled && (
        <p style={{ ...mutedText, flexBasis: '100%' }}>
          Keys are refused while the organization switch is off. An administrator can turn on agent
          access in Your data and access.
        </p>
      )}
    </>
  );
}
