import { useState } from 'react';
import { Link2, QrCode, Code, Globe, ExternalLink } from 'lucide-react';
import { buildVolunteerEmbedSnippet, displayVolunteerSignupUrl } from '@features/volunteer-public';
import { FONT } from './constants';
import CopyButton from './CopyButton';
import { actionButtonStyle } from './actionButtonStyle';
import { QrCodePanel } from './QrCodePanel';
import { EmbedPanel } from './EmbedPanel';

interface SignupPageCardProps {
  /** Absolute URL of the live volunteer page. */
  signupUrl: string;
  /** Id or name slug in the URL, needed to build the embed variant. */
  orgRef: string;
  orgName?: string;
  /** Origin the workspace is running on, so a preview copies a preview link. */
  origin?: string;
}

type OpenPanel = 'qr' | 'embed' | null;

/**
 * The card that hands out an organization's volunteer page.
 *
 * Every control here reaches something. Before T082 the URL pointed at a route
 * that did not exist and all three buttons had no `onClick` at all, so a
 * nonprofit could read this card, print the address on a flyer and send people
 * to a 404.
 */
const SignupPageCard = ({ signupUrl, orgRef, orgName, origin }: SignupPageCardProps) => {
  const [panel, setPanel] = useState<OpenPanel>(null);
  const toggle = (next: Exclude<OpenPanel, null>) => setPanel(panel === next ? null : next);

  return (
    <div
      style={{
        background: 'var(--ml-glass-surface-bg, #fff)',
        borderRadius: '14px',
        border: '1px solid rgba(0,0,0,0.06)',
        padding: '1.5rem',
        fontFamily: FONT,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
        <Link2 size={18} color="var(--ml-accent-volunteers, #7c3aed)" />
        <h4
          style={{
            margin: 0,
            fontSize: '0.95rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            fontFamily: FONT,
          }}
        >
          Volunteer Signup Page
        </h4>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          background: 'rgba(0,0,0,0.02)',
          borderRadius: '10px',
          padding: '0.75rem 1rem',
          marginBottom: '1rem',
          border: '1px solid rgba(0,0,0,0.06)',
        }}
      >
        <Globe size={14} color="#888" />
        <span
          style={{
            flex: 1,
            fontSize: '0.85rem',
            color: 'var(--ml-accent-volunteers, #7c3aed)',
            fontWeight: '600',
            fontFamily: FONT,
            wordBreak: 'break-all',
          }}
        >
          {displayVolunteerSignupUrl(signupUrl)}
        </span>
        <CopyButton text={signupUrl} />
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => toggle('qr')}
          aria-expanded={panel === 'qr'}
          style={actionButtonStyle(panel === 'qr')}
        >
          <QrCode size={14} /> {panel === 'qr' ? 'Hide QR Code' : 'Generate QR Code'}
        </button>
        <button
          type="button"
          onClick={() => toggle('embed')}
          aria-expanded={panel === 'embed'}
          style={actionButtonStyle(panel === 'embed')}
        >
          <Code size={14} /> {panel === 'embed' ? 'Hide Embed Code' : 'Embed Widget'}
        </button>
        <a href={signupUrl} target="_blank" rel="noopener noreferrer" style={actionButtonStyle()}>
          <ExternalLink size={14} /> Preview Page
        </a>
      </div>

      {panel === 'qr' && <QrCodePanel url={signupUrl} orgName={orgName} />}
      {panel === 'embed' && (
        <EmbedPanel snippet={buildVolunteerEmbedSnippet({ idOrSlug: orgRef, orgName, origin })} />
      )}
    </div>
  );
};

export default SignupPageCard;
