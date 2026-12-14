/**
 * @module features/settings/skills/WebsiteImportCard
 *
 * "Website import" control for the Skills settings panel. It detects the
 * nonprofit's website (a read-only `suggest_site` call that crawls nothing and
 * writes nothing), lets the admin correct the URL, and runs the GOVERNED scan
 * directly: crawl -> extract -> one `phil_work_items` draft per candidate
 * program at `pending_approval`. No `nonprofit_programs` row is written here;
 * the human approves each draft from the pending-actions inbox on Home.
 *
 * Until this cell the button dispatched an `open-phil` event carrying the phrase
 * "Import programs from our website" and relied on a client-side keyword
 * detector to answer with a canned import card. That detector
 * (`philActionDetectors.ts`) was deleted in 36949de05, and Phil has no
 * website-import skill, so the phrase reached the model as ordinary chat and the
 * import never ran. The button is now the action rather than a phrase that hoped
 * something was listening.
 */
import React from 'react';
import { Globe, Loader2, Check, AlertCircle } from 'lucide-react';
import { SettingsCtaButton } from '../components/settingsUi';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';
import { describeWebsiteImportResult, useWebsiteImportRun } from './useWebsiteImportRun';

type WebsiteImportCardProps = {
  nonprofitId: string | undefined;
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.45rem 0.6rem',
  borderRadius: 8,
  border: `1px solid ${T.borderSubtle}`,
  background: T.surface,
  color: T.ink,
  fontSize: '0.8rem',
  fontFamily: 'inherit',
};

const statusRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.4rem',
  marginTop: '0.6rem',
  fontSize: '0.75rem',
  lineHeight: 1.5,
};

function WebsiteImportStatus({
  state,
}: {
  state: ReturnType<typeof useWebsiteImportRun>;
}): React.ReactElement | null {
  if (state.phase === 'detecting') {
    return (
      <div style={{ ...statusRowStyle, color: T.muted }}>
        <Loader2 size={13} aria-hidden className="spin" /> Checking your website…
      </div>
    );
  }
  if (state.phase === 'running') {
    return (
      <div style={{ ...statusRowStyle, color: T.muted }}>
        <Loader2 size={13} aria-hidden className="spin" /> Reading your site and drafting programs.
        This can take a minute.
      </div>
    );
  }
  if (state.error) {
    return (
      <div style={{ ...statusRowStyle, color: T.gold }} role="alert">
        <AlertCircle size={13} aria-hidden /> {state.error}
      </div>
    );
  }
  if (state.phase === 'done' && state.result) {
    return (
      <div style={{ ...statusRowStyle, color: T.ink }} role="status">
        <Check size={13} aria-hidden style={{ color: T.gold, flexShrink: 0, marginTop: 2 }} />
        <span>
          {describeWebsiteImportResult(state.result)}
          {state.result.workItemCount > 0 ? (
            <>
              {' '}
              You will find them under <strong>Needs you</strong> on your home page.
            </>
          ) : null}
        </span>
      </div>
    );
  }
  if (state.suggestion?.source === 'inferred') {
    return (
      <div style={{ ...statusRowStyle, color: T.muted }}>
        We guessed this address from your organization name. Check it before you run the import.
      </div>
    );
  }
  return null;
}

export function WebsiteImportCard({ nonprofitId }: WebsiteImportCardProps) {
  const state = useWebsiteImportRun(nonprofitId);
  const busy = state.phase === 'running' || state.phase === 'detecting';

  return (
    <div style={{ padding: '1rem 1.1rem' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.7rem' }}>
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            background: T.goldSoft,
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          <Globe size={16} aria-hidden style={{ color: T.gold }} />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: '0.88rem', fontWeight: 600, color: T.ink }}>Website import</div>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', lineHeight: 1.5, color: T.muted }}>
            We read your public website and draft your programs. Every draft waits for your
            approval, so nothing is saved to your workspace until you say so.
          </p>

          <label
            htmlFor="website-import-url"
            style={{
              display: 'block',
              marginTop: '0.7rem',
              marginBottom: '0.3rem',
              fontSize: '0.74rem',
              fontWeight: 600,
              color: T.ink,
            }}
          >
            Website to read
          </label>
          <input
            id="website-import-url"
            type="url"
            inputMode="url"
            placeholder="https://your-organization.org"
            value={state.url}
            onChange={(event) => state.setUrl(event.target.value)}
            disabled={!nonprofitId || busy}
            style={inputStyle}
          />

          <WebsiteImportStatus state={state} />
        </div>
      </div>

      <div style={{ marginTop: '0.85rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <SettingsCtaButton
          type="button"
          variant="primary"
          size="compact"
          onClick={() => void state.run()}
          disabled={!state.canRun}
        >
          {state.phase === 'running' ? 'Reading your site…' : 'Run website import'}
        </SettingsCtaButton>
        {!busy ? (
          <SettingsCtaButton
            type="button"
            variant="secondary"
            size="compact"
            onClick={() => void state.detect()}
            disabled={!nonprofitId}
          >
            Re-check site
          </SettingsCtaButton>
        ) : null}
      </div>
    </div>
  );
}
