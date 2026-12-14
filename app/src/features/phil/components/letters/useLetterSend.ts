import React from 'react';
import { assistantActions } from '@api';
import {
  LETTER_FILL_INS,
  buildLetterMessages,
  draftProblems,
  parseRecipients,
  resolveRecipients,
  type LetterMessage,
  type LetterRecipient,
} from '@lib/letters/fillIns';

/**
 * The send state behind the letter sheet, kept out of `PhilLetterEditor` so that
 * file stays a shell under the modularity cap.
 *
 * ONE PIPELINE, TWO REVIEW DEPTHS. "One person" and "a list" differ only in how
 * many recipients they produce. Both render every message before review and both
 * queue the same governed action, so the single send is not a second code path
 * with its own bugs; it is a list of one.
 *
 * IT GOES THROUGH `mailer-send`, NOT `letter-send`, EVEN FOR ONE RECIPIENT.
 * `letter-send` calls `emailApi.send` WITHOUT a `nonprofitId`, and `send-email`
 * builds its consent guard as `nonprofitId ? guardClient() : null`, so that path
 * skipped the opt-out check entirely and shipped `complianceFooterHtml({})`,
 * which returns an empty string: no unsubscribe link, no sender identification,
 * no List-Unsubscribe header. `mailer-send` passes the id and gets the guard.
 *
 * NOTHING HERE SENDS. `mailer-send` is a WRITE_ACTION that is not classified low
 * or medium risk, so `autonomyRequiresApproval` treats it as high risk at every
 * autonomy level: it always drafts a `phil_work_items` entry, and the send runs
 * later, only once a human approves it from their inbox.
 *
 * No `any`.
 */

export type SendMode = 'one' | 'many';

export interface LetterSendState {
  open: boolean;
  setOpen: (open: boolean) => void;
  mode: SendMode;
  setMode: (mode: SendMode) => void;

  subject: string;
  setSubject: (value: string) => void;
  one: LetterRecipient;
  setOne: (recipient: LetterRecipient) => void;
  pasted: string;
  setPasted: (value: string) => void;

  /** Reachable, deduped. */
  eligible: LetterRecipient[];
  /** Named but unreachable. Shown so the count is honest, never sent. */
  excluded: LetterRecipient[];
  /** Lines the parser could not read. */
  rejected: string[];
  /** Fill-in ids the letter uses that need a value per person. */
  neededFillIns: string[];
  setValue: (email: string, fieldId: string, value: string) => void;

  removed: Set<string>;
  toggleRecipient: (email: string) => void;
  opened: Set<string>;
  markOpened: (email: string) => void;

  /** Every message, rendered exactly as the handler will send it. */
  messages: LetterMessage[];
  problems: string[];
  queueing: boolean;
  queued: string;
  error: string;
  queue: () => Promise<void>;
}

interface UseLetterSendOptions {
  /** The letter body as plain text, read fresh on every render. */
  bodyText: string;
  defaultSubject: string;
  nonprofitId?: string;
  conversationId?: string | null;
  userId?: string | null;
}

export function useLetterSend({
  bodyText,
  defaultSubject,
  nonprofitId,
  conversationId,
  userId,
}: UseLetterSendOptions): LetterSendState {
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<SendMode>('one');
  const [subject, setSubject] = React.useState(defaultSubject);
  const [one, setOne] = React.useState<LetterRecipient>({ name: '', email: '', values: {} });
  const [pasted, setPasted] = React.useState('');
  const [values, setValues] = React.useState<Record<string, Record<string, string>>>({});
  const [removed, setRemoved] = React.useState<Set<string>>(new Set());
  const [opened, setOpened] = React.useState<Set<string>>(new Set());
  const [queueing, setQueueing] = React.useState(false);
  const [queued, setQueued] = React.useState('');
  const [error, setError] = React.useState('');
  const pending = React.useRef(false);

  const parsed = React.useMemo(() => {
    if (mode === 'one') return { recipients: [one], rejected: [] as string[] };
    return parseRecipients(pasted);
  }, [mode, one, pasted]);

  const withValues = React.useMemo(
    () =>
      parsed.recipients.map((recipient) => ({
        ...recipient,
        values: values[recipient.email.trim().toLowerCase()] ?? recipient.values,
      })),
    [parsed.recipients, values],
  );

  const { eligible, excluded } = React.useMemo(() => resolveRecipients(withValues), [withValues]);

  const neededFillIns = React.useMemo(() => {
    const haystack = `${subject}\n${bodyText}`;
    return LETTER_FILL_INS.filter((field) => !field.derived && haystack.includes(field.token)).map(
      (field) => field.id,
    );
  }, [subject, bodyText]);

  const kept = React.useMemo(
    () => eligible.filter((r) => !removed.has(r.email.trim().toLowerCase())),
    [eligible, removed],
  );

  const messages = React.useMemo(
    () => buildLetterMessages(eligible, subject, bodyText),
    [eligible, subject, bodyText],
  );

  const problems = React.useMemo(
    () => draftProblems(kept, subject, bodyText),
    [kept, subject, bodyText],
  );

  const setValue = React.useCallback((email: string, fieldId: string, value: string) => {
    const key = email.trim().toLowerCase();
    setValues((prev) => ({ ...prev, [key]: { ...(prev[key] ?? {}), [fieldId]: value } }));
  }, []);

  const toggleRecipient = React.useCallback((email: string) => {
    const key = email.trim().toLowerCase();
    setRemoved((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const markOpened = React.useCallback((email: string) => {
    const key = email.trim().toLowerCase();
    setOpened((prev) => (prev.has(key) ? prev : new Set(prev).add(key)));
  }, []);

  const queue = React.useCallback(async () => {
    if (pending.current) return;
    if (!nonprofitId) {
      setError('This letter is not attached to an organization yet, so it cannot be queued.');
      return;
    }
    const invalid = draftProblems(kept, subject, bodyText);
    if (invalid.length > 0) {
      setError(invalid.join(' '));
      return;
    }
    const outgoing = buildLetterMessages(kept, subject, bodyText);
    pending.current = true;
    setQueueing(true);
    setError('');
    try {
      const label =
        outgoing.length === 1
          ? outgoing[0].name || outgoing[0].to
          : `${outgoing.length} recipients`;
      const result = await assistantActions.execute(
        'mailer-send',
        {
          title: `Letter to ${label}`,
          audienceLabel: label,
          subject: subject.trim(),
          messages: outgoing,
        },
        nonprofitId,
        {
          userId: userId ?? undefined,
          conversationId: conversationId ?? null,
          assistantKey: 'letter',
        },
      );
      if (result.success) {
        setQueued(
          `Queued for approval: ${outgoing.length} ${outgoing.length === 1 ? 'letter' : 'letters'} to ${label}.`,
        );
      } else {
        setError(result.message);
      }
    } catch {
      setError('Could not queue the letter. Try again.');
    } finally {
      pending.current = false;
      setQueueing(false);
    }
  }, [nonprofitId, kept, subject, bodyText, userId, conversationId]);

  return {
    open,
    setOpen,
    mode,
    setMode,
    subject,
    setSubject,
    one,
    setOne,
    pasted,
    setPasted,
    eligible,
    excluded,
    rejected: parsed.rejected,
    neededFillIns,
    setValue,
    removed,
    toggleRecipient,
    opened,
    markOpened,
    messages,
    problems,
    queueing,
    queued,
    error,
    queue,
  };
}
