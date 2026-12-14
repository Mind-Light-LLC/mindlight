import type { PhilDraftDisplay, PhilDraftDisplayField } from './philAskFirstDraft';
import styles from './philCreationDraftCard.module.css';

function FieldValue({ field }: { field: PhilDraftDisplayField }) {
  if (field.state === 'asking') {
    return <span className={styles.asking}>Asking now</span>;
  }
  if (!field.value) {
    return <span className={styles.empty}>Not set yet</span>;
  }
  return (
    <>
      <span className={styles.value}>{field.value}</span>
      {field.state === 'suggested' ? <span className={styles.suggestedTag}>Suggested</span> : null}
      {field.source ? <span className={styles.source}>from {field.source}</span> : null}
    </>
  );
}

/**
 * The record Phil is drafting while it asks, filled in as answers come back.
 * Display only: nothing is saved until the person approves the staged action.
 * Paints in `--phil-draft-accent`, then the ask-first accent.
 */
export function PhilCreationDraftCard({ draft }: { draft: PhilDraftDisplay }) {
  const total = draft.fields.length;
  const filled = draft.fields.filter((field) => field.state === 'filled').length;
  return (
    <section
      className={styles.card}
      aria-label={`Draft: ${draft.title}`}
      data-testid="phil-creation-draft"
    >
      <div className={styles.head}>
        <span className={styles.eyebrow}>Draft, not saved yet</span>
        <span className={styles.progress}>
          {filled} of {total} filled
        </span>
      </div>
      <p className={styles.title}>{draft.title}</p>
      <dl className={styles.fields}>
        {draft.fields.map((field) => (
          <div
            key={field.key}
            className={styles.row}
            data-state={field.state}
            data-testid={`phil-draft-field-${field.key}`}
          >
            <dt className={styles.label}>{field.label}</dt>
            <dd className={styles.cell}>
              <FieldValue field={field} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
