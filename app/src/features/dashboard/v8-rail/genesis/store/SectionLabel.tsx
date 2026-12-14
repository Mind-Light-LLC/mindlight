import styles from './storePane.module.css';

export interface SectionLabelProps {
  label: string;
  count?: string;
  bordered?: boolean;
  id?: string;
}

export function SectionLabel({ label, count, bordered = false, id }: SectionLabelProps) {
  const classes = bordered
    ? `${styles.sectionLabel} ${styles.sectionLabelBordered}`
    : styles.sectionLabel;

  return (
    <div className={classes} data-bordered={bordered ? 'true' : undefined}>
      <span id={id} className={styles.sectionLabelText}>
        {label}
      </span>
      {count !== undefined ? <span className={styles.sectionLabelCount}>{count}</span> : null}
    </div>
  );
}
