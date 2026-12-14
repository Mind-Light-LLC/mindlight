import React, { useCallback, useState } from 'react';
import { adminApi } from '@api';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import {
  initialWhiteGloveSteps,
  runWhiteGlovePrep,
  type WhiteGloveStepState,
} from './whiteGloveOrchestration';

interface OrgOption {
  id: string;
  name: string;
  website_url: string | null;
  owner_id: string | null;
  logo_url: string | null;
}

const ROLE_OPTIONS = [
  { value: 'executive_director', label: 'Executive Director' },
  { value: 'admin', label: 'Admin' },
  { value: 'development_director', label: 'Development Director' },
  { value: 'program_director', label: 'Program Director' },
  { value: 'staff', label: 'Staff' },
];

const GOLD = '#D4AF37';
const PANEL = 'rgba(255,255,255,0.03)';
const HAIRLINE = 'rgba(255,255,255,0.08)';

/**
 * White-glove onboarding console: pick (or find) a nonprofit, prepare its
 * workspace server-side (enrich + seed), and invite the real user in one motion.
 * The invitee accepts via `/join?token=` and lands in the ready workspace with no
 * approval wait. All three steps are authorized for a platform admin even on an
 * unclaimed org. Mounted standalone at /admin/white-glove (platform-admin only);
 * the page shell lives in WhiteGloveRoute.
 */
export default function WhiteGloveConsole(): JSX.Element {
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<OrgOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [org, setOrg] = useState<OrgOption | null>(null);

  const [siteUrl, setSiteUrl] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [role, setRole] = useState('executive_director');
  const [runEnrich, setRunEnrich] = useState(true);
  const [runSeed, setRunSeed] = useState(true);
  const [runInvite, setRunInvite] = useState(true);

  const [steps, setSteps] = useState<WhiteGloveStepState[] | null>(null);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState<boolean | null>(null);

  const search = useCallback(async () => {
    const t = term.trim();
    if (!t) return;
    setSearching(true);
    try {
      const { data } = await adminApi.searchNonprofitsByName(t);
      setResults((data as OrgOption[] | null) ?? []);
    } finally {
      setSearching(false);
    }
  }, [term]);

  const pickOrg = useCallback((o: OrgOption) => {
    setOrg(o);
    setResults([]);
    setTerm(o.name);
    setSiteUrl(o.website_url ?? '');
    setSteps(null);
    setDone(null);
  }, []);

  const run = useCallback(async () => {
    if (!org) return;
    const params = {
      nonprofitId: org.id,
      siteUrl,
      inviteEmail,
      role,
      runEnrich,
      runSeed,
      runInvite,
    };
    setRunning(true);
    setDone(null);
    setSteps(initialWhiteGloveSteps(params));
    try {
      const result = await runWhiteGlovePrep(params, setSteps);
      setDone(result.ok);
    } finally {
      setRunning(false);
    }
  }, [org, siteUrl, inviteEmail, role, runEnrich, runSeed, runInvite]);

  const canRun = !!org && !running && (!runInvite || /\S+@\S+\.\S+/.test(inviteEmail.trim()));

  return (
    <div style={{ maxWidth: 720, color: '#ddd', fontFamily: 'Manrope, sans-serif' }}>
      <h2
        style={{
          color: GOLD,
          letterSpacing: '2px',
          fontSize: '0.9rem',
          textTransform: 'uppercase',
        }}
      >
        White-Glove Onboarding
      </h2>
      <p style={{ color: '#888', fontSize: '0.8rem', lineHeight: 1.6, marginTop: '0.4rem' }}>
        Find a nonprofit, prepare its workspace, and invite the user. They accept the emailed link,
        confirm their email, and land in a ready workspace. No approval step.
      </p>

      {/* Step 1: pick org */}
      <section style={sectionStyle}>
        <label style={labelStyle}>1. Organization</label>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void search();
            }}
            placeholder="Search by name…"
            style={inputStyle}
          />
          <button onClick={() => void search()} disabled={searching} style={secondaryBtn}>
            {searching ? 'Searching…' : 'Search'}
          </button>
        </div>
        {results.length > 0 && (
          <div style={{ marginTop: '0.5rem', border: `1px solid ${HAIRLINE}`, borderRadius: 8 }}>
            {results.map((o) => (
              <button key={o.id} onClick={() => pickOrg(o)} style={resultRow}>
                <span style={{ color: '#eee' }}>{o.name}</span>
                <span style={{ color: o.owner_id ? '#e67e22' : '#2ecc71', fontSize: '0.65rem' }}>
                  {o.owner_id ? 'claimed' : 'unclaimed'}
                </span>
              </button>
            ))}
          </div>
        )}
        {org && (
          <div style={{ marginTop: '0.5rem', fontSize: '0.75rem', color: '#aaa' }}>
            Selected: <span style={{ color: GOLD }}>{org.name}</span>{' '}
            <span style={{ color: '#666' }}>({org.id})</span>
          </div>
        )}
      </section>

      {/* Step 2: prepare */}
      <section style={sectionStyle}>
        <label style={labelStyle}>2. Prepare the workspace</label>
        <ToggleRow
          checked={runEnrich}
          onChange={setRunEnrich}
          label="Enrich finances + ground Phil"
        />
        <ToggleRow
          checked={runSeed}
          onChange={setRunSeed}
          label="Seed programs + campaigns from their website"
        />
        {runSeed && (
          <input
            value={siteUrl}
            onChange={(e) => setSiteUrl(e.target.value)}
            placeholder="https://theirsite.org"
            style={{ ...inputStyle, marginTop: '0.4rem' }}
          />
        )}
      </section>

      {/* Step 3: invite */}
      <section style={sectionStyle}>
        <label style={labelStyle}>3. Invite the user</label>
        <ToggleRow
          checked={runInvite}
          onChange={setRunInvite}
          label="Send an instant-join invitation"
        />
        {runInvite && (
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.4rem' }}>
            <input
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="them@theirorg.org"
              style={inputStyle}
            />
            <CustomSelect
              value={role}
              onChange={(e) => setRole(e.target.value)}
              options={ROLE_OPTIONS}
              style={selectStyle}
            />
          </div>
        )}
      </section>

      <button onClick={() => void run()} disabled={!canRun} style={primaryBtn(canRun)}>
        {running ? 'Preparing…' : 'Prepare & invite'}
      </button>

      {steps && (
        <div
          style={{ marginTop: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}
        >
          {steps.map((s) => (
            <div key={s.id} style={stepRow}>
              <span style={{ fontSize: '1rem' }}>{stepIcon(s.status)}</span>
              <span style={{ color: '#ddd', fontSize: '0.8rem' }}>{s.label}</span>
              {s.detail && (
                <span
                  style={{
                    marginLeft: 'auto',
                    fontSize: '0.7rem',
                    color: s.status === 'error' ? '#e74c3c' : '#888',
                  }}
                >
                  {s.detail}
                </span>
              )}
            </div>
          ))}
          {done !== null && (
            <div
              style={{
                marginTop: '0.6rem',
                fontSize: '0.8rem',
                color: done ? '#2ecc71' : '#e67e22',
              }}
            >
              {done
                ? 'Workspace prepared. The user can accept their invite and start immediately.'
                : 'Finished with some steps needing attention (see details above).'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ToggleRow({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}): JSX.Element {
  return (
    <label
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.6rem',
        cursor: 'pointer',
        padding: '0.3rem 0',
      }}
    >
      <Checkbox checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span style={{ fontSize: '0.8rem', color: '#ccc' }}>{label}</span>
    </label>
  );
}

function stepIcon(status: WhiteGloveStepState['status']): string {
  switch (status) {
    case 'done':
      return '✅';
    case 'running':
      return '⏳';
    case 'error':
      return '⚠️';
    case 'skipped':
      return '⏭️';
    default:
      return '•';
  }
}

const sectionStyle: React.CSSProperties = {
  marginTop: '1.2rem',
  padding: '1rem',
  background: PANEL,
  border: `1px solid ${HAIRLINE}`,
  borderRadius: 10,
};
const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.7rem',
  color: GOLD,
  letterSpacing: '1px',
  textTransform: 'uppercase',
  marginBottom: '0.6rem',
};
const inputStyle: React.CSSProperties = {
  flex: 1,
  padding: '0.6rem 0.8rem',
  background: '#0c0c10',
  border: `1px solid ${HAIRLINE}`,
  borderRadius: 8,
  color: '#eee',
  fontSize: '0.8rem',
  outline: 'none',
};
const selectStyle: React.CSSProperties = {
  ...inputStyle,
  flex: '0 0 auto',
  minWidth: 160,
};
const secondaryBtn: React.CSSProperties = {
  padding: '0.6rem 1rem',
  background: 'transparent',
  border: `1px solid ${GOLD}`,
  color: GOLD,
  borderRadius: 8,
  cursor: 'pointer',
  fontSize: '0.75rem',
};
const primaryBtn = (enabled: boolean): React.CSSProperties => ({
  marginTop: '1.4rem',
  padding: '0.85rem 1.6rem',
  background: enabled ? GOLD : 'rgba(212,175,55,0.25)',
  color: enabled ? '#000' : '#777',
  border: 'none',
  borderRadius: 8,
  cursor: enabled ? 'pointer' : 'not-allowed',
  fontWeight: 700,
  fontSize: '0.8rem',
  textTransform: 'uppercase',
  letterSpacing: '1px',
});
const resultRow: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  width: '100%',
  padding: '0.6rem 0.8rem',
  background: 'transparent',
  border: 'none',
  borderBottom: `1px solid ${HAIRLINE}`,
  cursor: 'pointer',
  textAlign: 'left',
};
const stepRow: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.6rem',
  padding: '0.5rem 0.8rem',
  background: PANEL,
  border: `1px solid ${HAIRLINE}`,
  borderRadius: 8,
};
