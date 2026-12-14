/**
 * FormsTab — the staff side of program intake forms.
 *
 * The engine shipped without a way to reach it: `nonprofit_forms` and
 * `form_responses` have existed for months, the public submission page is live
 * at `/f/:formId`, and there was no screen anywhere to see a form, publish one,
 * or copy its link. Same shape as the staff picker that lived in an unmounted
 * wizard: a capability nobody could use is not a capability.
 *
 * Read + publish only, deliberately. Composing a form is the generator's job
 * (`formDescriptorV1`); this is where a person reviews what was composed and
 * decides whether it goes live. Publishing is its own action so it can never
 * happen as a side effect of an edit.
 */
import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileText, Link2, Loader2 } from 'lucide-react';
import { programFormsApi, type ProgramForm } from '@api';
import { GlassCard, EmptyState } from '@components/ui/glass';
import { colors } from '@styles/tokens';
import { FormDescriptorFields } from '@features/forms';
import type { ProgramRecord } from './types';

const ACCENT = colors.successDark;
const INK = 'var(--ml-color-text-primary, #111827)';
const INK_MUTED = 'var(--ml-color-text-muted, #64748b)';

export interface FormsTabProps {
  programs: ProgramRecord[];
  isFree: unknown;
}

interface Loaded {
  program: ProgramRecord;
  forms: ProgramForm[];
}

function publicUrl(formId: string): string {
  if (typeof window === 'undefined') return `/f/${formId}`;
  return `${window.location.origin}/f/${formId}`;
}

function FormRow({ form, canManage }: { form: ProgramForm; canManage: boolean }) {
  const [published, setPublished] = useState(form.is_active && form.allow_anonymous);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedBundle, setCopiedBundle] = useState(false);

  const toggle = useCallback(async () => {
    setBusy(true);
    const next = !published;
    try {
      const { error } = await programFormsApi.setPublished(form.id, next);
      if (!error) setPublished(next);
    } finally {
      setBusy(false);
    }
  }, [form.id, published]);

  const copy = useCallback(() => {
    void navigator.clipboard?.writeText(publicUrl(form.id));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }, [form.id]);

  const copyImessageBundle = useCallback(() => {
    const formLink = publicUrl(form.id);
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://www.mindlight.studio';
    const volunteerLink = `${origin}/volunteer/${encodeURIComponent(form.nonprofit_id)}`;
    const bundle = `${form.title}: ${formLink}\nText Phil (voice or any language): imessage:+14156954023\nInvite & community page: ${volunteerLink}`;
    void navigator.clipboard?.writeText(bundle);
    setCopiedBundle(true);
    window.setTimeout(() => setCopiedBundle(false), 1800);
  }, [form.id, form.nonprofit_id, form.title]);

  return (
    <div
      style={{
        border: `1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.10))`,
        borderRadius: 14,
        padding: '0.9rem 1rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.6rem', flexWrap: 'wrap' }}>
        <strong style={{ fontSize: '0.95rem', color: INK }}>{form.title}</strong>
        <span
          style={{
            fontSize: '0.66rem',
            fontWeight: 800,
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
            color: published ? ACCENT : INK_MUTED,
          }}
        >
          {published ? 'Open' : 'Draft'}
        </span>
        <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: INK_MUTED }}>
          {form.response_count ?? 0} response{(form.response_count ?? 0) === 1 ? '' : 's'}
        </span>
      </div>

      {/* The descriptor's own review flags, surfaced before anyone publishes. */}
      {form.descriptor?.reviewNotes?.length ? (
        <ul style={{ margin: 0, paddingLeft: '1.1rem' }}>
          {form.descriptor.reviewNotes.map((note) => (
            <li key={note} style={{ fontSize: '0.78rem', color: colors.warningDark }}>
              {note}
            </li>
          ))}
        </ul>
      ) : null}

      {form.descriptor ? (
        <details>
          <summary style={{ fontSize: '0.8rem', color: INK_MUTED, cursor: 'pointer' }}>
            {form.descriptor.fields.length} question
            {form.descriptor.fields.length === 1 ? '' : 's'}
          </summary>
          <div style={{ marginTop: '0.7rem', opacity: 0.85, pointerEvents: 'none' }}>
            <FormDescriptorFields
              descriptor={form.descriptor}
              answers={{}}
              onChange={() => {}}
              disabled
              accent={ACCENT}
            />
          </div>
        </details>
      ) : (
        <p style={{ margin: 0, fontSize: '0.8rem', color: colors.error }}>
          The questions on this form could not be read. It cannot be published until that is fixed.
        </p>
      )}

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {canManage && form.descriptor ? (
          <button
            type="button"
            onClick={() => void toggle()}
            disabled={busy}
            style={{
              minHeight: 38,
              padding: '0.4rem 0.8rem',
              borderRadius: 10,
              cursor: busy ? 'not-allowed' : 'pointer',
              fontFamily: 'inherit',
              fontSize: '0.8rem',
              fontWeight: 700,
              border: `1px solid ${ACCENT}`,
              background: published ? 'transparent' : ACCENT,
              color: published ? ACCENT : '#fff',
            }}
          >
            {busy ? 'Saving...' : published ? 'Close the form' : 'Publish'}
          </button>
        ) : null}

        {published ? (
          <>
            <button
              type="button"
              onClick={copy}
              style={{
                minHeight: 38,
                padding: '0.4rem 0.8rem',
                borderRadius: 10,
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.8rem',
                fontWeight: 700,
                border: `1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.12))`,
                background: 'transparent',
                color: INK,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <Link2 size={14} aria-hidden="true" /> {copied ? 'Copied' : 'Copy link'}
            </button>
            <button
              type="button"
              onClick={copyImessageBundle}
              style={{
                minHeight: 38,
                padding: '0.4rem 0.8rem',
                borderRadius: 10,
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: '0.8rem',
                fontWeight: 700,
                border: `1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.12))`,
                background: 'transparent',
                color: INK,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <Link2 size={14} aria-hidden="true" />{' '}
              {copiedBundle ? 'Invite bundle copied' : 'Copy iMessage + invite links'}
            </button>
            <a
              href={publicUrl(form.id)}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                minHeight: 38,
                padding: '0.4rem 0.8rem',
                borderRadius: 10,
                fontSize: '0.8rem',
                fontWeight: 700,
                color: INK_MUTED,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                textDecoration: 'none',
              }}
            >
              <ExternalLink size={14} aria-hidden="true" /> Open it
            </a>
          </>
        ) : null}
      </div>
    </div>
  );
}

export default function FormsTab({ programs, isFree }: FormsTabProps) {
  const [loaded, setLoaded] = useState<Loaded[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const canManage = !isFree;

  useEffect(() => {
    let cancelled = false;
    if (programs.length === 0) {
      setLoading(false);
      return undefined;
    }
    void Promise.all(
      programs.map(async (program) => {
        // `error` was being destructured away. The @api client never throws, so
        // a failed read returned data: null and this tab rendered "No forms yet",
        // telling a director they have no forms when the query actually failed.
        const { data, error } = await programFormsApi.listForProgram(String(program.id));
        return { program, forms: data ?? [], error };
      }),
    )
      .then((rows) => {
        if (cancelled) return;
        const failed = rows.find((r) => r.error);
        setLoadError(failed ? (failed.error?.message ?? 'Could not load your forms.') : null);
        setLoaded(rows.filter((r) => r.forms.length > 0));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [programs]);

  if (loading) {
    return (
      <GlassCard accent={ACCENT} padding="1.5rem">
        <p style={{ margin: 0, color: INK_MUTED, display: 'flex', gap: '0.5rem' }}>
          <Loader2 size={16} aria-hidden="true" /> Loading forms...
        </p>
      </GlassCard>
    );
  }

  if (loadError) {
    // Never fall through to the empty state on a failed read: "No forms yet" and
    // "we could not check" are different sentences and only one of them is true.
    return (
      <GlassCard accent={ACCENT} padding="1.5rem">
        <EmptyState
          surface="light"
          variant="error"
          icon={FileText}
          title="Could not load your forms"
          description={`${loadError} Nothing has been changed. Try again in a moment.`}
        />
      </GlassCard>
    );
  }

  if (loaded.length === 0) {
    return (
      <GlassCard accent={ACCENT} padding="1.5rem">
        <EmptyState
          surface="light"
          variant="success"
          icon={FileText}
          title="No forms yet"
          description="Ask Phil for an intake form for one of your programs. It arrives as a draft here, and nothing is public until you publish it."
        />
      </GlassCard>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {loaded.map(({ program, forms }) => (
        <GlassCard key={String(program.id)} accent={ACCENT} padding="1.25rem">
          <h3 style={{ margin: '0 0 0.8rem', fontSize: '1rem', color: INK }}>{program.name}</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {forms.map((form) => (
              <FormRow key={form.id} form={form} canManage={canManage} />
            ))}
          </div>
        </GlassCard>
      ))}
    </div>
  );
}
