import React from 'react';
import { motion } from 'framer-motion';
import { Link2, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';

import { FINANCIAL_TAB_ACCENT } from '../theme/financialGlassTheme';
import ConnectField from './ConnectField';
import ConnectWalkthrough from './ConnectWalkthrough';
import { walkthroughFor } from './connectWalkthroughs';
import { LIGHT_CARD, STATUS_TINTS } from './connectFieldTheme';

/**
 * Little Green Light's key form.
 *
 * Shares `ConnectField`, `ConnectWalkthrough` and the verified walkthrough
 * content with the four providers in `ApiKeyConnect`, while keeping its own
 * modal, which was a deliberate decision (see `apiKeyProviders.ts`). What it did
 * NOT share before was any of that, so the same defects had to be found twice:
 * the leading key icon drawn in a hairline colour, and a disabled submit button
 * whose label was white on a pale fill.
 *
 * Its card is white, like every other connect card, since 2026-08-17. It used to
 * be glass, which meant this form and `ApiKeyConnect` needed opposite palettes for
 * the same content. One card shape, one palette.
 *
 * The walkthrough replaced a sentence saying the key is under
 * "Settings > Integration Settings > LGL API". That path is right, but the page
 * it lands on is a REQUEST FORM until Little Green Light enables the API on the
 * account, which the old copy did not say. Someone whose account is not enabled
 * yet was being told their token was already there.
 */

interface LGLConnectFormProps {
  apiKey: string;
  setApiKey: (value: string) => void;
  connecting: boolean;
  handleConnect: (e: React.FormEvent) => void;
}

const LGLConnectForm = ({ apiKey, setApiKey, connecting, handleConnect }: LGLConnectFormProps) => {
  const walkthrough = walkthroughFor('littlegreenlight');
  const blocked = connecting || !apiKey.trim();

  return (
    <form
      onSubmit={handleConnect}
      style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}
    >
      {walkthrough && (
        <ConnectWalkthrough walkthrough={walkthrough} providerName="Little Green Light" />
      )}

      <ConnectField
        id="lgl-api-token"
        label="API Access Token"
        secret
        placeholder="Paste your LGL API key"
        value={apiKey}
        onChange={setApiKey}
      />

      <div
        style={{
          background: STATUS_TINTS.successFill,
          border: `1px solid ${STATUS_TINTS.successBorder}`,
          borderRadius: '12px',
          padding: '1rem',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.75rem',
        }}
      >
        <ShieldCheck
          size={18}
          color={LIGHT_CARD.successInk}
          style={{ flexShrink: 0, marginTop: '2px' }}
        />
        <span style={{ fontSize: '0.8rem', color: LIGHT_CARD.mutedInk, lineHeight: 1.5 }}>
          Your API key is encrypted (AES-256) and stored securely. Mind Light uses this to sync
          constituent and gift data for reporting.
        </span>
      </div>

      <motion.button
        whileHover={blocked ? undefined : { scale: 1.02 }}
        whileTap={blocked ? undefined : { scale: 0.98 }}
        type="submit"
        disabled={blocked}
        style={{
          width: '100%',
          padding: '1rem',
          background: blocked ? LIGHT_CARD.disabledFill : FINANCIAL_TAB_ACCENT,
          border: blocked ? `1px solid ${LIGHT_CARD.panelBorder}` : 'none',
          borderRadius: '12px',
          // Was '#fff' unconditionally, which put white text on the pale
          // disabled fill and left the button looking empty until a key was in.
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
            <Link2 size={18} />
            Connect Little Green Light
            <ArrowRight size={18} />
          </>
        )}
      </motion.button>
    </form>
  );
};

export default LGLConnectForm;
