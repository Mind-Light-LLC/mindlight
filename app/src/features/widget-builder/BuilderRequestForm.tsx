import type { FormEvent } from 'react';
import type { BuilderKind, BuilderTab } from './builderTypes';
import styles from './widgetBuilder.module.css';

interface BuilderRequestFormProps {
  tab: BuilderTab;
  kind: BuilderKind;
  prompt: string;
  busy: boolean;
  onKindChange: (kind: BuilderKind) => void;
  onPromptChange: (prompt: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function BuilderRequestForm({
  tab,
  kind,
  prompt,
  busy,
  onKindChange,
  onPromptChange,
  onSubmit,
}: BuilderRequestFormProps) {
  return (
    <form className={styles.requestForm} onSubmit={onSubmit}>
      <p className={styles.copy}>
        Describe one recurring job or program view. Phil will suggest a setup for you to edit.
      </p>
      <div className={styles.kindRow} aria-label="Widget kind">
        <button
          type="button"
          className={kind === 'task' ? styles.kindSelected : styles.kindButton}
          aria-pressed={kind === 'task'}
          disabled={busy}
          onClick={() => onKindChange('task')}
        >
          Task
        </button>
        {tab === 'programs' ? (
          <button
            type="button"
            className={kind === 'tool' ? styles.kindSelected : styles.kindButton}
            aria-pressed={kind === 'tool'}
            disabled={busy}
            onClick={() => onKindChange('tool')}
          >
            Tool
          </button>
        ) : null}
      </div>
      <label className={styles.fieldLabel} htmlFor="widget-builder-request">
        What should this widget do?
      </label>
      <textarea
        id="widget-builder-request"
        className={styles.textarea}
        value={prompt}
        rows={5}
        maxLength={1200}
        disabled={busy}
        placeholder="For example, show reports due from our grants this month."
        onChange={(event) => onPromptChange(event.target.value)}
      />
      <button
        type="submit"
        className={styles.primaryButton}
        disabled={busy || prompt.trim().length < 8}
      >
        {busy ? 'Drafting widget…' : 'Draft widget'}
      </button>
    </form>
  );
}
