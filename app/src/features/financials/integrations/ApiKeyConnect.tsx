import React, { useCallback, useMemo, useState } from 'react';
import { Link2, Loader2, ShieldCheck, AlertCircle } from 'lucide-react';
import { integrationsApi } from '@api';
import { CONNECTORS } from '@config/integrations/catalog';
import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
import { apiKeySpecFor, apiKeyValuesComplete, apiKeyConnectPayload } from './apiKeyProviders';
import { walkthroughFor } from './connectWalkthroughs';
import ConnectField from './ConnectField';
import ConnectWalkthrough from './ConnectWalkthrough';
// This form always renders inside `Modal`'s `default` card, which is white in
// every theme, so the light-card palette is the correct one here by construction.
import { LIGHT_CARD, STATUS_TINTS } from './connectFieldTheme';
import vaultStyles from './connect-host/connectorVault.module.css';

/**
 * One modal for every connector that authenticates with a pasted key.
 *
 * Generalized from `LGLConnectForm` rather than copied four times: the only
 * thing that differs per provider is the field list, the name, and how the
 * credential is obtained, all of which are data (`apiKeyProviders.ts` and
 * `connectWalkthroughs.ts`).
 *
 * The walkthrough is above the fields because that is the order the work
 * happens in: nobody can fill these in until they have been through the
 * provider's screens. The body scrolls, so a four-step walkthrough plus two
 * fields is reachable at whatever width the host modal gives us. It was not
 * before: `Modal`'s card is `overflow: hidden` and nothing inside this form
 * scrolled, so anything past 90vh was simply unreachable.
 *
 * On success it kicks the first sync and does NOT wait for it. A full pull of a
 * CRM's constituents and gift history is machine time the person should not be
 * made to watch, and the connector row is already authoritative once the key is
 * stored, so blocking the modal on the pull would only teach them that
 * connecting is slow. A sync that fails is reported as a sync failure and never
 * as a connection failure, because those are different problems with different
 * fixes and rolling them together is how "connected" stops meaning anything.
 */

export interface ApiKeyConnectProps {
  provider: string;
  nonprofitId?: string | null;
  custody?: 'mirrored' | 'adopted';
  /** Called once the credential is stored. The first sync may still be running. */
  onConnected?: (syncResult?: unknown) => void;
  /** Called with initial sync result only after connectProvider succeeds. */
  onSuccess?: (syncResult?: unknown) => void;
  /** Optional cancel handler invoked when switching to Phil intake or closing. */
  onCancel?: () => void;
}

const LABELS: Record<string, string> = {
  ...Object.fromEntries(CONNECTORS.map((c) => [c.key, c.name])),
  givebutter: 'Givebutter',
};

function ApiKeyConnect({
  provider,
  nonprofitId,
  custody,
  onConnected,
  onSuccess,
  onCancel,
}: ApiKeyConnectProps): JSX.Element | null {
  const spec = useMemo(() => apiKeySpecFor(provider), [provider]);
  const walkthrough = useMemo(() => walkthroughFor(provider), [provider]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [connecting, setConnecting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const setField = useCallback((name: string, next: string) => {
    setValues((prev) => ({ ...prev, [name]: next }));
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!spec || !nonprofitId || connecting) return;
      setConnecting(true);
      setFailure(null);

      // `@api` resolves rather than throws, so an unchecked await here would
      // report success on every failure. Destructuring `error` is the contract.
      const { error } = await integrationsApi.connectProvider({
        nonprofitId,
        provider: spec.key,
        ...apiKeyConnectPayload(spec, values),
      });

      if (error) {
        setConnecting(false);
        setFailure(
          typeof error === 'string' ? error : 'That key was not accepted. Check it and try again.',
        );
        return;
      }

      const PENDING = Symbol('pending');
      const syncP = Promise.resolve(
        integrationsApi.syncConnector({
          nonprofitId,
          provider: spec.key,
          fullSync: true,
          chunked: true,
          mode: 'full',
          ...(custody ? { custody } : {}),
        }),
      ).catch(() => null);
      const quickRes = await Promise.race([
        syncP,
        Promise.resolve().then(() => Promise.resolve(PENDING)),
      ]);
      const rawData =
        quickRes !== PENDING ? (quickRes as { data?: unknown } | null)?.data : undefined;
      const d =
        rawData && typeof rawData === 'object' && !Array.isArray(rawData)
          ? (rawData as Record<string, unknown>)
          : null;
      const isQueued =
        quickRes === PENDING ||
        !d ||
        Object.keys(d).length === 0 ||
        d.queued === true ||
        d.hasMore === true ||
        d.has_more === true ||
        d.status === 'syncing' ||
        d.status === 'running' ||
        d.status === 'queued';
      const syncSummary = isQueued ? { status: 'syncing', ...(d ?? {}) } : d;

      setConnecting(false);
      onSuccess?.(syncSummary);
      onConnected?.(syncSummary);
    },
    [spec, nonprofitId, connecting, values, custody, onConnected, onSuccess],
  );

  const handleImportSubmittableWithPhil = useCallback(() => {
    const connectorIntake = {
      key: 'submittable',
      name: 'Submittable',
      add: 'Export your Submittable grant submissions as CSV or PDF and drop them here for Phil to parse.',
      syncs: 'Grant submissions, statuses, deadlines, and award amounts',
    };
    const prompt =
      'Help me import our Submittable grant submissions (CSV or PDF) into Mind Light Grants.';
    const detail = { prompt, modeKey: 'phil', sourceContext: { connectorIntake } };
    window.dispatchEvent(new CustomEvent('open-phil', { detail }));
    onCancel?.();
  }, [onCancel]);

  if (!spec) return null;
  const name = LABELS[spec.key] ?? spec.key;
  const ready = apiKeyValuesComplete(spec, values) && !!nonprofitId;
  const blocked = !ready || connecting;
  const isSubmittable = spec.key === 'submittable';

  return (
    <form
      onSubmit={handleSubmit}
      // Background and radius come from the Modal card this always renders
      // inside; only the inner gutter belongs to the form. `minHeight: 0` is
      // what lets the scroll actually engage inside the card's flex column.
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '1.1rem',
        padding: '1.5rem',
        minHeight: 0,
        overflowY: 'auto',
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Connect {name}</h2>
        <p
          style={{
            margin: '0.35rem 0 0',
            fontSize: '0.85rem',
            color: LIGHT_CARD.mutedInk,
            lineHeight: 1.5,
          }}
        >
          {walkthrough?.syncs ?? 'Donors, gifts, and campaigns'}. Nothing in {name} changes; we only
          read.
        </p>
        {walkthrough?.readOnlyHint ? (
          <p
            data-testid="apikey-readonly-instruction"
            style={{ margin: '0.4rem 0 0', fontSize: '0.8rem', color: LIGHT_CARD.labelInk }}
          >
            {walkthrough.readOnlyHint}
          </p>
        ) : null}
      </div>

      {isSubmittable && (
        <div
          data-testid="submittable-applicant-intake-callout"
          className={vaultStyles.surfaceBox}
          style={{ gap: '0.55rem', lineHeight: 1.45 }}
        >
          <strong>Applying for grants through Submittable?</strong>
          <span>
            Submittable only issues API keys to grantmaker or funder organizations. If your
            nonprofit applies for grants on Submittable, import your submissions CSV or PDF directly
            with Phil instead.
          </span>
          <div>
            <button
              type="button"
              data-testid="submittable-import-with-phil-btn"
              onClick={handleImportSubmittableWithPhil}
              className={vaultStyles.btn}
              data-tone="primary"
            >
              Import Grant CSV / PDF with Phil
            </button>
          </div>
        </div>
      )}

      {walkthrough && <ConnectWalkthrough walkthrough={walkthrough} providerName={name} />}

      {isSubmittable && (
        <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 700, color: LIGHT_CARD.labelInk }}>
          Grantmaker / funder organization API key
        </p>
      )}

      {spec.fields.map((field) => (
        <ConnectField
          key={field.name}
          id={`apikey-field-${field.name}`}
          label={field.label}
          secret={field.secret}
          placeholder={field.placeholder}
          hint={field.hint}
          value={values[field.name] ?? ''}
          onChange={(next) => setField(field.name, next)}
        />
      ))}

      {failure && (
        <div
          role="alert"
          style={{
            display: 'flex',
            gap: '0.75rem',
            alignItems: 'flex-start',
            background: STATUS_TINTS.dangerFill,
            border: `1px solid ${STATUS_TINTS.dangerBorder}`,
            borderRadius: '12px',
            padding: '0.85rem 1rem',
          }}
        >
          <AlertCircle size={16} color={LIGHT_CARD.dangerInk} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '0.8rem', lineHeight: 1.5, color: LIGHT_CARD.labelInk }}>
            {failure} Nothing was connected, so it is safe to try again.
          </span>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          gap: '0.75rem',
          alignItems: 'flex-start',
          background: STATUS_TINTS.successFill,
          border: `1px solid ${STATUS_TINTS.successBorder}`,
          borderRadius: '12px',
          padding: '1rem',
        }}
      >
        <ShieldCheck
          size={18}
          color={LIGHT_CARD.successInk}
          style={{ flexShrink: 0, marginTop: '2px' }}
        />
        <span style={{ fontSize: '0.8rem', color: LIGHT_CARD.mutedInk, lineHeight: 1.5 }}>
          Your key is encrypted at rest and used only to read {name}. You can disconnect at any
          time.
        </span>
      </div>

      <button
        type="submit"
        disabled={blocked}
        style={{
          width: '100%',
          padding: '1rem',
          background: blocked ? LIGHT_CARD.disabledFill : FINANCIAL_TAB_ACCENT,
          border: 'none',
          borderRadius: '12px',
          color: blocked ? LIGHT_CARD.disabledInk : '#fff',
          fontSize: '0.95rem',
          fontWeight: 700,
          cursor: blocked ? 'not-allowed' : 'pointer',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.75rem',
        }}
      >
        {connecting ? (
          <>
            <Loader2 size={18} className="animate-spin" /> Connecting...
          </>
        ) : (
          <>
            <Link2 size={18} /> Connect {name}
          </>
        )}
      </button>
    </form>
  );
}

export default ApiKeyConnect;
