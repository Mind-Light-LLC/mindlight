import React, { useState } from 'react';
import { Link2, MessageCircle, Mic, Users } from 'lucide-react';
import {
  buildFormInviteLinks,
  FORM_LANGUAGE_OPTIONS,
  getFormUiStrings,
  type SupportedFormLocale,
} from './formAccessibilityAndLocale';

const INK = 'var(--ml-color-text-primary, #111827)';
const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';
const BORDER = 'var(--ml-color-border-subtle, rgba(15,23,42,0.12))';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<SpeechRecognitionAlternativeLike>>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function VoiceFieldDictationButton({
  locale,
  fieldLabel,
  disabled,
  onTranscript,
}: {
  locale: SupportedFormLocale;
  fieldLabel: string;
  disabled?: boolean;
  onTranscript: (spoken: string) => void;
}): JSX.Element | null {
  const [listening, setListening] = useState(false);
  const ctor = getSpeechRecognitionCtor();
  if (!ctor) return null;

  const ui = getFormUiStrings(locale);
  const langMeta = FORM_LANGUAGE_OPTIONS.find((o) => o.code === locale) ?? FORM_LANGUAGE_OPTIONS[0];

  const startDictation = () => {
    if (disabled || listening) return;
    try {
      const rec = new ctor();
      rec.lang = langMeta.speechLang;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListening(true);
      rec.onresult = (event) => {
        const text = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
        if (text) onTranscript(text);
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <button
      type="button"
      onClick={startDictation}
      disabled={disabled || listening}
      aria-label={`${ui.speakButton}: ${fieldLabel}`}
      style={{
        minHeight: '44px',
        padding: '0.35rem 0.75rem',
        borderRadius: 999,
        border: `1px solid ${BORDER}`,
        background: 'transparent',
        color: INK,
        fontSize: '0.78rem',
        fontWeight: 700,
        fontFamily: 'inherit',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.35rem',
      }}
    >
      <Mic size={14} aria-hidden="true" />
      {listening ? ui.listeningButton : ui.speakButton}
    </button>
  );
}

export function FormLanguageBar({
  locale,
  onSelectLocale,
  accent,
}: {
  locale: SupportedFormLocale;
  onSelectLocale: (next: SupportedFormLocale) => void;
  accent: string;
}): JSX.Element {
  const ui = getFormUiStrings(locale);
  return (
    <nav
      aria-label={ui.languageBarLabel}
      data-testid="form-language-bar"
      style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}
    >
      {FORM_LANGUAGE_OPTIONS.map((opt) => {
        const active = opt.code === locale;
        return (
          <button
            key={opt.code}
            type="button"
            lang={opt.code}
            aria-pressed={active}
            onClick={() => onSelectLocale(opt.code)}
            style={{
              minHeight: '44px',
              padding: '0.35rem 0.75rem',
              borderRadius: 999,
              border: `1px solid ${active ? accent : BORDER}`,
              background: active ? accent : 'transparent',
              color: active ? '#fff' : INK,
              fontSize: '0.8rem',
              fontWeight: 700,
              fontFamily: 'inherit',
              cursor: 'pointer',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </nav>
  );
}

export function FormInviteLinksFooter({
  formId,
  formTitle,
  nonprofitId,
  locale,
}: {
  formId: string;
  formTitle: string;
  nonprofitId: string;
  locale: SupportedFormLocale;
}): JSX.Element {
  const [copied, setCopied] = useState(false);
  const ui = getFormUiStrings(locale);
  const links = buildFormInviteLinks({ formId, formTitle, nonprofitId, locale });

  const copyInvite = () => {
    void navigator.clipboard?.writeText(links.shareFormUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const pillBtnStyle: React.CSSProperties = {
    minHeight: '44px',
    padding: '0.45rem 0.85rem',
    borderRadius: 12,
    border: `1px solid ${BORDER}`,
    background: 'transparent',
    color: INK,
    fontSize: '0.82rem',
    fontWeight: 700,
    fontFamily: 'inherit',
    textDecoration: 'none',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.4rem',
    cursor: 'pointer',
  };

  return (
    <section
      aria-label={ui.inviteHeading}
      data-testid="form-invite-links-footer"
      style={{
        marginTop: '0.75rem',
        paddingTop: '1rem',
        borderTop: `1px solid ${BORDER}`,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
      }}
    >
      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: INK_MUTED }}>
        {ui.inviteHeading}
      </span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        <a href={links.imessageHref} style={pillBtnStyle} data-testid="form-invite-imessage-link">
          <MessageCircle size={15} aria-hidden="true" />
          {ui.inviteTextPhil}
        </a>
        <button
          type="button"
          onClick={copyInvite}
          style={pillBtnStyle}
          data-testid="form-invite-copy-btn"
        >
          <Link2 size={15} aria-hidden="true" />
          {copied ? ui.inviteCopied : ui.inviteShareForm}
        </button>
        <a href={links.volunteerUrl} style={pillBtnStyle} data-testid="form-invite-volunteer-link">
          <Users size={15} aria-hidden="true" />
          {ui.inviteVolunteerPage}
        </a>
      </div>
    </section>
  );
}
