import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { PhilNotifyPrefs } from '@api';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import TimePicker from '@components/ui/TimePicker';
import { GlassButton } from '@components/ui/glass';
import { semantic, typography } from '@styles/tokens';
import {
  DAILY_CAP_MAX,
  browserTimezones,
  clockToMinutes,
  detectBrowserTimezone,
  minutesToClock,
  quietWindowSummary,
  timezoneOptions,
} from './notifyPrefsModel';
import { usePhilNotifyPrefs, type PhilNotifyPrefsState } from './usePhilNotifyPrefs';
import styles from './philInbox.module.css';

export interface PhilNotifyPrefsSectionProps {
  state: PhilNotifyPrefsState;
}

const INK = 'var(--ml-color-text-primary)';
const MUTED = 'var(--ml-color-text-muted)';
const CARD_BG = 'var(--ml-color-surface-card)';
const BORDER = 'var(--ml-color-border-subtle)';
const BORDER_STRONG = 'var(--ml-color-border-strong)';

const formStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '14px',
  padding: '8px 6px 4px',
  fontFamily: typography.family,
  color: INK,
};

const fieldsetStyle: CSSProperties = {
  margin: 0,
  padding: '12px 14px',
  borderRadius: '14px',
  border: `1px solid ${BORDER}`,
  background: CARD_BG,
  display: 'flex',
  flexDirection: 'column',
  gap: '10px',
};

const legendStyle: CSSProperties = {
  padding: '0 4px',
  fontSize: '0.84rem',
  fontWeight: 800,
  color: INK,
};

const checkRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '10px',
  minHeight: '44px',
  cursor: 'pointer',
  fontSize: '0.88rem',
  fontWeight: 600,
};

const hintStyle: CSSProperties = {
  display: 'block',
  marginTop: '2px',
  fontSize: '0.78rem',
  fontWeight: 500,
  lineHeight: 1.45,
  color: MUTED,
};

const gridRowStyle: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px',
  alignItems: 'flex-end',
};

const fieldLabelStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  fontSize: '0.8rem',
  fontWeight: 700,
  color: INK,
};

const inputStyle: CSSProperties = {
  minHeight: '44px',
  padding: '0 10px',
  borderRadius: '10px',
  border: `1px solid ${BORDER_STRONG}`,
  background: 'var(--ml-color-bg-surface)',
  color: INK,
  fontFamily: typography.family,
  fontSize: '0.86rem',
};

const footerStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
  flexWrap: 'wrap',
  paddingTop: '2px',
};

/**
 * Delivery preferences form for `public.phil_notify_prefs` (AO6 Part 2):
 * SMS and email channel toggles, local quiet hours, IANA timezone, and daily cap.
 */
export function PhilNotifyPrefsSection({ state }: PhilNotifyPrefsSectionProps): JSX.Element {
  const { prefs, loading, loadError, saving, saveError, save } = state;
  const [draft, setDraft] = useState<PhilNotifyPrefs | null>(prefs);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setDraft(prefs);
  }, [prefs]);

  const detectedTz = useMemo(() => detectBrowserTimezone(), []);
  const zones = useMemo(
    () => timezoneOptions(draft?.timezone ?? detectedTz, browserTimezones()),
    [draft?.timezone, detectedTz],
  );

  if (loading) {
    return (
      <p className={styles.empty} role="status">
        Loading delivery preferences.
      </p>
    );
  }

  if (loadError || !draft) {
    return (
      <p className={styles.empty} role="alert">
        Delivery preferences could not be loaded right now, so changes are paused to protect your
        saved settings.
      </p>
    );
  }

  const update = (patch: Partial<PhilNotifyPrefs>) => {
    setSaved(false);
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleClockChange = (key: 'quietStartMinute' | 'quietEndMinute', raw: string) => {
    const parsed = clockToMinutes(raw);
    if (parsed !== null) update({ [key]: parsed });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const ok = await save(draft);
    setSaved(ok);
  };

  return (
    <form
      style={formStyle}
      onSubmit={(e) => void handleSubmit(e)}
      aria-label="Delivery preferences"
      data-testid="phil-notify-prefs-form"
    >
      <fieldset style={fieldsetStyle}>
        <legend style={legendStyle}>Channels</legend>
        <label style={checkRowStyle}>
          <Checkbox
            size={18}
            style={{ marginTop: 2 }}
            checked={draft.inboxEnabled}
            onChange={(e) => update({ inboxEnabled: e.target.checked })}
          />
          <span>
            In-app inbox
            <span style={hintStyle}>Background updates and items waiting for your review.</span>
          </span>
        </label>
        <label style={checkRowStyle}>
          <Checkbox
            size={18}
            style={{ marginTop: 2 }}
            checked={draft.smsEnabled}
            onChange={(e) => update({ smsEnabled: e.target.checked })}
          />
          <span>
            Text message (SMS)
            <span style={hintStyle}>
              Sent only to a verified phone with active SMS consent. Reply STOP anytime to opt out.
            </span>
          </span>
        </label>
        <label style={checkRowStyle}>
          <Checkbox
            size={18}
            style={{ marginTop: 2 }}
            checked={draft.emailEnabled}
            onChange={(e) => update({ emailEnabled: e.target.checked })}
          />
          <span>
            Email
            <span style={hintStyle}>Sent to your workspace sign-in address.</span>
          </span>
        </label>
      </fieldset>

      <fieldset style={fieldsetStyle}>
        <legend style={legendStyle}>Quiet hours and timezone</legend>
        <span style={hintStyle}>
          {quietWindowSummary(draft)}. Texts and emails pause during quiet hours; the inbox still
          records updates.
        </span>
        <div style={gridRowStyle}>
          <label style={fieldLabelStyle}>
            Quiet start
            <TimePicker
              id="phil-quiet-start"
              aria-label="Quiet start"
              value={minutesToClock(draft.quietStartMinute)}
              onChange={(value) => handleClockChange('quietStartMinute', value)}
            />
          </label>
          <label style={fieldLabelStyle}>
            Quiet end
            <TimePicker
              id="phil-quiet-end"
              aria-label="Quiet end"
              value={minutesToClock(draft.quietEndMinute)}
              onChange={(value) => handleClockChange('quietEndMinute', value)}
            />
          </label>
          <div style={{ ...fieldLabelStyle, flex: '1 1 200px' }}>
            <span aria-hidden="true">Timezone</span>
            <CustomSelect
              aria-label="Timezone"
              value={draft.timezone}
              onChange={(e) => update({ timezone: String(e.target.value) })}
              options={zones.map((zone) => ({ value: zone, label: zone.replace(/_/g, ' ') }))}
            />
          </div>
        </div>
        {detectedTz !== draft.timezone ? (
          <div>
            <button
              type="button"
              className={styles.textButton}
              onClick={() => update({ timezone: detectedTz })}
            >
              Use browser timezone ({detectedTz.replace(/_/g, ' ')})
            </button>
          </div>
        ) : null}
      </fieldset>

      <fieldset style={fieldsetStyle}>
        <legend style={legendStyle}>Daily limit</legend>
        <label style={fieldLabelStyle}>
          Maximum texts and emails per day (0 to {DAILY_CAP_MAX})
          <input
            style={{ ...inputStyle, maxWidth: '120px' }}
            type="number"
            min={0}
            max={DAILY_CAP_MAX}
            step={1}
            value={draft.dailyCap}
            onChange={(e) => update({ dailyCap: Number(e.target.value) })}
          />
        </label>
      </fieldset>

      <div style={footerStyle}>
        <div style={{ flex: '1 1 180px' }}>
          {saveError ? (
            <p
              role="alert"
              style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700, color: semantic.danger }}
            >
              {saveError}
            </p>
          ) : saved ? (
            <p
              role="status"
              style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700, color: MUTED }}
            >
              Delivery preferences saved.
            </p>
          ) : null}
        </div>
        <GlassButton type="submit" tone="gold" size="sm" disabled={saving}>
          {saving ? 'Saving' : 'Save preferences'}
        </GlassButton>
      </div>
    </form>
  );
}

export function ConnectedPhilNotifyPrefsSection(): JSX.Element {
  const state = usePhilNotifyPrefs(true);
  return <PhilNotifyPrefsSection state={state} />;
}
