/**
 * PublicFormPage - the mobile/web respondent page at `/f/:formId`.
 *
 * Supports:
 *   - 7 community languages (`en`, `es`, `zh`, `tl`, `vi`, `ko`, `ar` with RTL)
 *   - Editable `#prefill=...` answers prepared from a voice memo or Phil chat
 *   - HMAC-signed `?rt=...` receipt token so submitting sends a localized
 *     confirmation + shareable invite links back to the user's iMessage thread
 *   - WCAG 2.2 AA error announcements, focus-first-invalid, and shareable
 *     nonprofit invite & connection links below.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router';
import { programFormsApi, type ProgramForm } from '@api';
import { colors } from '@styles/tokens';
import {
  FormDescriptorFields,
  findMissingRequired,
  type FormAnswers,
} from './FormDescriptorFields';
import {
  decodeHashPrefill,
  FORM_LANGUAGE_OPTIONS,
  getFormUiStrings,
  resolveFormLocale,
  type SupportedFormLocale,
} from './formAccessibilityAndLocale';
import { FormInviteLinksFooter, FormLanguageBar } from './FormVoiceAndInviteBar';

const ACCENT = colors.successDark;
const INK = 'var(--ml-color-text-primary, #111827)';
const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';

type Phase = 'loading' | 'ready' | 'unavailable' | 'sending' | 'sent' | 'failed';

export default function PublicFormPage() {
  const { formId } = useParams<{ formId: string }>();
  const location = useLocation();
  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

  const [locale, setLocale] = useState<SupportedFormLocale>(() =>
    resolveFormLocale(
      searchParams.get('lang'),
      typeof navigator !== 'undefined' ? navigator.language : 'en',
    ),
  );
  const receiptToken = searchParams.get('rt');
  const initialPrefill = useMemo(() => decodeHashPrefill(location.hash), [location.hash]);
  const hasPrefill = Object.keys(initialPrefill).length > 0;

  const [form, setForm] = useState<ProgramForm | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [answers, setAnswers] = useState<FormAnswers>(initialPrefill);
  const [missing, setMissing] = useState<string[]>([]);

  const ui = getFormUiStrings(locale);
  const isRtl = FORM_LANGUAGE_OPTIONS.find((o) => o.code === locale)?.rtl === true;

  useEffect(() => {
    let cancelled = false;
    if (!formId) {
      setPhase('unavailable');
      return undefined;
    }
    void programFormsApi
      .getPublished(formId)
      .then(({ data }) => {
        if (cancelled) return;
        if (!data || !data.descriptor) {
          setPhase('unavailable');
          return;
        }
        setForm(data);
        setPhase('ready');
      })
      .catch(() => {
        if (!cancelled) setPhase('unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, [formId]);

  const setAnswer = useCallback((key: string, value: string | string[]) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    setMissing((prev) => prev.filter((k) => k !== key));
  }, []);

  const descriptor = form?.descriptor ?? null;

  const submit = useCallback(async () => {
    if (!form || !descriptor) return;
    const gaps = findMissingRequired(descriptor, answers);
    if (gaps.length > 0) {
      setMissing(gaps);
      const firstEl = document.getElementById(`form-field-${gaps[0]}`);
      firstEl?.focus();
      return;
    }
    setPhase('sending');
    try {
      const { error } = await programFormsApi.submit(form, answers, { receiptToken });
      setPhase(error ? 'failed' : 'sent');
    } catch {
      setPhase('failed');
    }
  }, [form, descriptor, answers, receiptToken]);

  const shell: React.CSSProperties = useMemo(
    () => ({
      minHeight: '100vh',
      background: 'var(--ml-color-bg-app, #fafaf8)',
      display: 'flex',
      justifyContent: 'center',
      padding: '2rem 1.25rem 4rem',
    }),
    [],
  );

  if (phase === 'loading') {
    return (
      <main style={shell} dir={isRtl ? 'rtl' : 'ltr'} lang={locale}>
        <p role="status" style={{ color: INK_MUTED }}>
          {ui.loading}
        </p>
      </main>
    );
  }

  if (phase === 'unavailable' || !form || !descriptor) {
    return (
      <main style={shell} dir={isRtl ? 'rtl' : 'ltr'} lang={locale}>
        <div
          style={{
            width: '100%',
            maxWidth: 560,
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          <FormLanguageBar locale={locale} onSelectLocale={setLocale} accent={ACCENT} />
          <h1 style={{ fontSize: '1.3rem', color: INK, margin: 0 }}>{ui.unavailableTitle}</h1>
          <p style={{ color: INK_MUTED, margin: 0 }}>{ui.unavailableBody}</p>
        </div>
      </main>
    );
  }

  if (phase === 'sent') {
    return (
      <main style={shell} dir={isRtl ? 'rtl' : 'ltr'} lang={locale}>
        <div
          style={{
            width: '100%',
            maxWidth: 560,
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem',
          }}
        >
          <FormLanguageBar locale={locale} onSelectLocale={setLocale} accent={ACCENT} />
          <div role="status" aria-live="polite">
            <h1 style={{ fontSize: '1.35rem', color: INK, margin: 0 }}>{ui.sentTitle}</h1>
            <p style={{ color: INK_MUTED, marginTop: '0.5rem' }}>
              {descriptor.confirmationMessage || ui.sentDefaultBody}
            </p>
          </div>
          <FormInviteLinksFooter
            formId={form.id}
            formTitle={descriptor.title}
            nonprofitId={form.nonprofit_id}
            locale={locale}
          />
        </div>
      </main>
    );
  }

  const sending = phase === 'sending';

  return (
    <main style={shell} dir={isRtl ? 'rtl' : 'ltr'} lang={locale}>
      <div
        style={{
          width: '100%',
          maxWidth: 560,
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
        }}
      >
        <FormLanguageBar locale={locale} onSelectLocale={setLocale} accent={ACCENT} />

        <div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: INK, margin: 0 }}>
            {descriptor.title}
          </h1>
          {descriptor.description ? (
            <p style={{ color: INK_MUTED, marginTop: '0.4rem' }}>{descriptor.description}</p>
          ) : null}
        </div>

        {hasPrefill ? (
          <div
            role="status"
            data-testid="form-prefill-banner"
            style={{
              padding: '0.7rem 0.9rem',
              borderRadius: 10,
              background: 'rgba(5, 150, 105, 0.08)',
              color: INK,
              fontSize: '0.84rem',
            }}
          >
            {ui.prefilledNotice}
          </div>
        ) : null}

        {missing.length > 0 ? (
          <div
            role="alert"
            aria-live="assertive"
            style={{
              color: 'var(--ml-color-danger, #dc2626)',
              fontSize: '0.85rem',
              fontWeight: 600,
            }}
          >
            {ui.missingRequiredSummary(missing.length)}
          </div>
        ) : null}

        <FormDescriptorFields
          descriptor={descriptor}
          answers={answers}
          onChange={setAnswer}
          missingKeys={missing}
          disabled={sending}
          accent={ACCENT}
          locale={locale}
        />

        {phase === 'failed' ? (
          <p
            role="alert"
            style={{ color: 'var(--ml-color-danger, #dc2626)', fontSize: '0.85rem', margin: 0 }}
          >
            {ui.failedBanner}
          </p>
        ) : null}

        <button
          type="button"
          onClick={() => void submit()}
          disabled={sending}
          style={{
            minHeight: '48px',
            borderRadius: 12,
            border: 'none',
            background: ACCENT,
            color: '#fff',
            fontSize: '0.95rem',
            fontWeight: 800,
            fontFamily: 'inherit',
            cursor: sending ? 'not-allowed' : 'pointer',
          }}
        >
          {sending ? ui.sendingButton : ui.sendButton}
        </button>

        <FormInviteLinksFooter
          formId={form.id}
          formTitle={descriptor.title}
          nonprofitId={form.nonprofit_id}
          locale={locale}
        />
      </div>
    </main>
  );
}
