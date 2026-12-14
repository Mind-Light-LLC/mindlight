import React, { useCallback, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { assistantActions } from '@api';
import { getPhilDomainRegistryEntry } from '../../domain/philDomainRegistry';
import { useWorkspacePhilSignals } from '../../contexts/WorkspacePhilSignalsContext';
import { dispatchDashboardTabNavigation } from '../../runtime/philUiActionBus';
import { DASHBOARD_TAB_ACCENTS } from '../../shell/navigation';
import type { PhilIntakeFormV1 } from '../../types';
import { buildPhilIntakePayload } from './buildPhilIntakePayload';
import { initialIntakeFieldValues } from './intakeDefaultValues';
import { PhilCanvasGoToTabLink } from '../PhilCanvasGoToTabLink';
import { PhilIntakeFieldRow } from './PhilIntakeFieldRow';
import { PhilIntakeQueuedBanner } from './PhilIntakeQueuedBanner';
import { usePhilIntakePickerOptions } from './usePhilIntakePickerOptions';

import styles from './PhilDomainIntakeCard.module.css';

const fieldListVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.09, delayChildren: 0.38 },
  },
};

const fieldRowVariants = {
  hidden: { opacity: 0, y: 14 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring', stiffness: 260, damping: 28 },
  },
};

/** First word as accent — reads as a topic line, not a flat form label */
function formatHeadlineTopic(title: string): React.ReactNode {
  const t = title.trim();
  const i = t.indexOf(' ');
  if (i <= 0 || i > 24) {
    return t;
  }
  return (
    <>
      <span className={styles.headlineAccent}>{t.slice(0, i)}</span>
      {t.slice(i)}
    </>
  );
}

type Props = {
  form: PhilIntakeFormV1;
  nonprofitId: string | null | undefined;
  conversationId: string | null;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  allowNavigate: boolean;
};

export function PhilDomainIntakeCard({
  form,
  nonprofitId,
  conversationId,
  userId,
  userEmail,
  userName,
  allowNavigate,
}: Props) {
  const { bumpTabSignal } = useWorkspacePhilSignals();
  const entry = getPhilDomainRegistryEntry(form.domainKey);
  const accent = entry?.accent ?? DASHBOARD_TAB_ACCENTS.phil;

  const needsTeamRoster = useMemo(
    () => form.fields.some((f) => f.optionsSource === 'nonprofit_team_roster'),
    [form.fields],
  );
  const needsPrograms = useMemo(
    () =>
      form.fields.some(
        (f) => f.kind === 'program_picker' || f.optionsSource === 'nonprofit_programs',
      ),
    [form.fields],
  );
  const needsGrants = useMemo(
    () =>
      form.fields.some(
        (f) => f.kind === 'grant_picker' || f.optionsSource === 'nonprofit_open_grants',
      ),
    [form.fields],
  );

  const { loading: teamLoading, options: teamOptions } = usePhilIntakePickerOptions(
    nonprofitId,
    needsTeamRoster ? 'nonprofit_team_roster' : null,
  );
  const { loading: programsLoading, options: programOptions } = usePhilIntakePickerOptions(
    nonprofitId,
    needsPrograms ? 'nonprofit_programs' : null,
  );
  const { loading: grantsLoading, options: grantOptions } = usePhilIntakePickerOptions(
    nonprofitId,
    needsGrants ? 'nonprofit_open_grants' : null,
  );

  const initial = useMemo(() => initialIntakeFieldValues(form.fields), [form.fields]);

  const [values, setValues] = useState<Record<string, string>>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const onChange = useCallback((id: string, v: string) => {
    setError(null);
    setValues((p) => ({ ...p, [id]: v }));
  }, []);

  const onSubmit = useCallback(async () => {
    if (!nonprofitId) {
      setError('Missing workspace. Refresh and try again.');
      return;
    }
    setBusy(true);
    setError(null);
    const payload = buildPhilIntakePayload(form, values);
    const assistantKey = form.assistantAuditKey || entry?.assistantAuditKey;
    const result = await assistantActions.execute(
      form.assistantAction,
      payload,
      nonprofitId,
      {
        userId: userId || undefined,
        userEmail: userEmail || undefined,
        userName: userName || undefined,
        conversationId: conversationId || null,
        assistantKey: assistantKey || undefined,
      },
      { fromAiToolSuggestion: false },
    );
    setBusy(false);
    if (!result.success) {
      setError(result.message);
      return;
    }
    setDone(true);
    window.dispatchEvent(
      new CustomEvent('show-toast', { detail: { message: result.message, type: 'success' } }),
    );
    bumpTabSignal(form.modeKey, 1);
    if (allowNavigate && entry) {
      dispatchDashboardTabNavigation(form.modeKey, `Open ${entry.label}`);
    }
  }, [
    nonprofitId,
    form,
    values,
    userId,
    userEmail,
    userName,
    conversationId,
    entry,
    allowNavigate,
    bumpTabSignal,
  ]);

  const accentVar = { ['--phil-intake-accent' as string]: accent } as React.CSSProperties;

  if (done) {
    return (
      <PhilIntakeQueuedBanner
        accent={accent}
        finishHint={entry?.finishHint ?? 'Check the highlighted workspace tab.'}
      />
    );
  }

  return (
    <motion.div
      className={styles.card}
      data-phil-intake-paper="true"
      style={accentVar}
      initial={{ opacity: 0, y: 22, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 200, damping: 30, mass: 0.85 }}
    >
      <div className={styles.cardInner}>
        <motion.header
          className={styles.hero}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.14, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className={styles.eyebrowRow}>
            <div className={styles.contextChip} aria-hidden>
              <span className={styles.contextChipDot} />
              Agent suggestion
            </div>
            {entry?.label ? <span className={styles.domainEyebrow}>{entry.label}</span> : null}
          </div>
          {form.title ? (
            <h2
              className={`${styles.headline} ${
                form.intro ? styles.headline_withIntroBelow : styles.headline_solitary
              }`}
            >
              {formatHeadlineTopic(form.title)}
            </h2>
          ) : null}
          {form.intro ? (
            <p
              className={`${styles.intro} ${
                form.fields.length > 0 ? styles.intro_withFieldsBelow : ''
              }`}
            >
              {form.intro}
            </p>
          ) : null}
        </motion.header>

        <div className={styles.fieldsSection}>
          <div className={styles.fieldsSectionLabel}>Confirm · approval queue</div>
          <motion.div
            className={styles.fields}
            variants={fieldListVariants}
            initial="hidden"
            animate="show"
          >
            {form.fields.map((f) => {
              let loadedOptions = [] as typeof teamOptions;
              let loadingOptions = false;
              if (f.kind === 'program_picker' || f.optionsSource === 'nonprofit_programs') {
                loadedOptions = programOptions;
                loadingOptions = programsLoading;
              } else if (f.kind === 'grant_picker' || f.optionsSource === 'nonprofit_open_grants') {
                loadedOptions = grantOptions;
                loadingOptions = grantsLoading;
              } else if (f.optionsSource === 'nonprofit_team_roster') {
                loadedOptions = teamOptions;
                loadingOptions = teamLoading;
              }
              return (
                <motion.div key={f.id} variants={fieldRowVariants}>
                  <PhilIntakeFieldRow
                    field={f}
                    value={values[f.id] ?? ''}
                    onChange={onChange}
                    busy={busy}
                    loadedOptions={loadedOptions}
                    loadingOptions={loadingOptions}
                  />
                </motion.div>
              );
            })}
          </motion.div>
        </div>

        {error ? <div className={styles.error}>{error}</div> : null}

        <button
          type="button"
          onClick={onSubmit}
          disabled={busy}
          className={styles.submit}
          style={accentVar}
        >
          {busy ? (
            <>
              <Loader2 className={styles.submitSpinner} size={17} strokeWidth={2.4} aria-hidden />
              Sending to approval…
            </>
          ) : (
            'Queue for approval'
          )}
        </button>

        <div className={styles.workspaceSkipRow}>
          <PhilCanvasGoToTabLink
            modeKey={form.modeKey}
            label={entry ? `Open ${entry.label} workspace` : 'Open workspace tab'}
          />
        </div>
      </div>
    </motion.div>
  );
}
