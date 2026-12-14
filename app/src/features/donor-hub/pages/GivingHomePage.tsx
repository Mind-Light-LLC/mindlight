import React, { useState } from 'react';
import { ExternalLink, Send } from 'lucide-react';
import { philDonorTurn } from '@api';
import { brand, semantic, tint } from '@styles/tokens';
import { formatUsd } from '../lib/giving';
import { givenThisYear, organizationsSupported, recurringGiftOrgs } from '../lib/donorHomeMetrics';
import PhilPrincipalBriefCard from '../components/PhilPrincipalBriefCard';
import type { DonorDonationRow } from '../types';

/**
 * Donor Home: three metric cards from real donations data. Sublabels state
 * the definitions plainly so the numbers cannot overclaim; the zero state is
 * an honest line, never a fabricated chart.
 */
export interface GivingHomePageProps {
  donations: DonorDonationRow[];
  donationsLoading: boolean;
  livePhilEnabled?: boolean;
}

interface DonorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  donateUrl?: string | null;
}

const STARTER_PROMPTS: ReadonlyArray<{ id: string; label: string; prompt: string }> = [
  {
    id: 'tax',
    label: '2026 CPA tax summary',
    prompt:
      'Summarize my 2026 tax receipts across Every.org, Zeffy, and Chariot DAFpay for my CPA.',
  },
  {
    id: 'impact',
    label: 'Program progress on my gifts',
    prompt: 'What published program updates exist for the nonprofits I support?',
  },
  {
    id: 'give',
    label: 'Give via Every.org or DAFpay',
    prompt: 'Prepare a 1-tap Every.org or Chariot DAFpay giving link for my supported nonprofit.',
  },
  {
    id: 'recurring',
    label: 'Manage recurring gifts',
    prompt: 'How do I manage my recurring donations across Every.org, Zeffy, and Mind Light?',
  },
];

const EVERY_ORG_URL_RE = /https:\/\/www\.every\.org\/[^\s)"'\]]+/i;

const CARD_STYLE: React.CSSProperties = {
  flex: '1 1 160px',
  minWidth: '160px',
  padding: '1.1rem 1.2rem',
  background: 'rgba(255, 255, 255, 0.03)',
  border: '1px solid rgba(255, 255, 255, 0.08)',
  borderRadius: '14px',
};

const CARD_LABEL_STYLE: React.CSSProperties = {
  fontSize: '0.62rem',
  color: '#D4AF37',
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  fontWeight: 800,
};

const CARD_SUB_STYLE: React.CSSProperties = {
  fontSize: '0.6rem',
  color: '#888',
  marginTop: '0.3rem',
};

export const DonorLiveChatDock = ({ donations }: { donations: DonorDonationRow[] }) => {
  const [messages, setMessages] = useState<DonorChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);

  const completed = donations.filter((d) => d.status === 'completed');
  const uniqueOrgs = Array.from(
    new Set(completed.map((d) => d.nonprofit_id).filter((id): id is string => Boolean(id))),
  );
  const singleOrgId = uniqueOrgs.length === 1 ? uniqueOrgs[0] : null;

  const sendPrompt = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || loading) return;
    const priorHistory = messages.map((m) => ({ role: m.role, content: m.text }));
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: trimmed }]);
    setDraft('');
    setErrorText(null);
    setLoading(true);

    try {
      const result = await philDonorTurn({
        prompt: trimmed,
        nonprofitId: singleOrgId,
        history: priorHistory,
        conversationId,
      });
      if (result.error || !result.envelope) {
        setErrorText(
          result.error?.message || 'Phil could not complete that request right now. Please retry.',
        );
        return;
      }
      if (result.envelope.meta?.sessionId) setConversationId(result.envelope.meta.sessionId);
      const replyText = result.envelope.message.text.trim();
      const urlMatch = replyText.match(EVERY_ORG_URL_RE);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${result.envelope?.meta?.runId ?? Date.now()}`,
          role: 'assistant',
          text: replyText,
          donateUrl: urlMatch ? urlMatch[0] : null,
        },
      ]);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unexpected connection error.');
    } finally {
      setLoading(false);
    }
  };

  const canSend = !loading && draft.trim().length > 0;
  return (
    <div data-testid="phil-donor-live-chat" style={{ marginTop: '0.85rem' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.85rem' }}>
        {STARTER_PROMPTS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`phil-donor-starter-${item.id}`}
            disabled={loading}
            onClick={() => void sendPrompt(item.prompt)}
            style={{
              minHeight: '44px',
              padding: '0.45rem 0.8rem',
              borderRadius: '10px',
              fontSize: '0.7rem',
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              border: `1px solid ${tint(brand.gold, 0.35)}`,
              background: tint(brand.gold, 0.1),
              color: brand.goldWash,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        style={{
          padding: '0.9rem 1rem',
          borderRadius: '12px',
          background: 'rgba(0, 0, 0, 0.25)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        {messages.length === 0 && !loading && !errorText && (
          <p
            data-testid="phil-donor-live-empty"
            style={{
              fontSize: '0.75rem',
              color: 'rgba(255, 255, 255, 0.72)',
              margin: 0,
              lineHeight: 1.6,
            }}
          >
            Ask Phil about your 501(c)(3) tax receipts, Chariot DAFpay grants, Zeffy event splits,
            published program updates, or a 1-tap Every.org giving link.
          </p>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
              maxWidth: '92%',
              padding: '0.65rem 0.85rem',
              borderRadius: '12px',
              background:
                msg.role === 'user' ? tint(brand.gold, 0.18) : 'rgba(255, 255, 255, 0.05)',
              border:
                msg.role === 'user'
                  ? `1px solid ${tint(brand.gold, 0.4)}`
                  : '1px solid rgba(255, 255, 255, 0.08)',
              fontSize: '0.76rem',
              color: brand.goldWash,
              lineHeight: 1.6,
            }}
          >
            <div style={{ whiteSpace: 'pre-wrap' }}>{msg.text}</div>
            {msg.donateUrl && (
              <a
                href={msg.donateUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="phil-donor-giving-cta"
                style={{
                  marginTop: '0.6rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  minHeight: '44px',
                  padding: '0.45rem 0.9rem',
                  borderRadius: '10px',
                  background: tint(semantic.success, 0.18),
                  border: `1px solid ${tint(semantic.success, 0.45)}`,
                  color: brand.goldWash,
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                Continue on Every.org / DAFpay
                <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
          </div>
        ))}

        {loading && (
          <div
            role="status"
            aria-live="polite"
            data-testid="phil-donor-live-loading"
            style={{ fontSize: '0.73rem', color: brand.gold, fontWeight: 600 }}
          >
            Working on it: checking your verified giving record...
          </div>
        )}

        {errorText && (
          <div
            role="alert"
            data-testid="phil-donor-live-error"
            style={{
              padding: '0.6rem 0.8rem',
              borderRadius: '10px',
              background: tint(semantic.danger, 0.16),
              border: `1px solid ${tint(semantic.danger, 0.45)}`,
              color: brand.goldWash,
              fontSize: '0.73rem',
              lineHeight: 1.5,
            }}
          >
            {errorText}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendPrompt(draft);
          }}
          style={{ display: 'flex', gap: '0.5rem', marginTop: '0.2rem' }}
        >
          <input
            type="text"
            aria-label="Ask Phil about your giving"
            placeholder="Ask Phil about tax receipts, DAF grants, or program updates..."
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={loading}
            style={{
              flex: 1,
              minHeight: '44px',
              padding: '0.5rem 0.85rem',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.16)',
              background: 'rgba(255, 255, 255, 0.04)',
              color: brand.goldWash,
              fontSize: '0.76rem',
            }}
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message to Phil"
            style={{
              minHeight: '44px',
              minWidth: '44px',
              padding: '0 0.9rem',
              borderRadius: '10px',
              border: `1px solid ${tint(brand.gold, 0.45)}`,
              background: canSend ? tint(brand.gold, 0.22) : 'rgba(255, 255, 255, 0.04)',
              color: brand.gold,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: canSend ? 'pointer' : 'not-allowed',
            }}
          >
            <Send size={15} aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
};

const GivingHomePage = ({
  donations,
  donationsLoading,
  livePhilEnabled = false,
}: GivingHomePageProps) => {
  if (donationsLoading) {
    return <div style={{ fontSize: '0.7rem', color: '#888' }}>Loading donations…</div>;
  }

  const year = new Date().getUTCFullYear();
  const given = givenThisYear(donations);
  const orgs = organizationsSupported(donations);
  const recurring = recurringGiftOrgs(donations);
  const allZero = given === 0 && orgs === 0 && recurring === 0;

  return (
    <div>
      <h1 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 1.2rem' }}>Your giving</h1>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem' }}>
        <div style={CARD_STYLE}>
          <div style={CARD_LABEL_STYLE}>Given this year</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.4rem' }}>
            {formatUsd(given)}
          </div>
          <div style={CARD_SUB_STYLE}>completed gifts in {year}</div>
        </div>
        <div style={CARD_STYLE}>
          <div style={CARD_LABEL_STYLE}>Organizations supported</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.4rem' }}>{orgs}</div>
          <div style={CARD_SUB_STYLE}>all time, completed gifts</div>
        </div>
        <div style={CARD_STYLE}>
          <div style={CARD_LABEL_STYLE}>Recurring gifts</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, marginTop: '0.4rem' }}>
            {recurring}
          </div>
          <div style={CARD_SUB_STYLE}>organizations with a recurring gift</div>
        </div>
      </div>

      {allZero && (
        <p style={{ fontSize: '0.74rem', color: '#999', marginTop: '1.4rem', lineHeight: 1.6 }}>
          No gifts yet. Totals appear here after your first completed donation.
        </p>
      )}

      <PhilPrincipalBriefCard
        donations={donations}
        defaultRole="donor"
        liveChatSlot={livePhilEnabled ? <DonorLiveChatDock donations={donations} /> : undefined}
      />
    </div>
  );
};

export default GivingHomePage;
