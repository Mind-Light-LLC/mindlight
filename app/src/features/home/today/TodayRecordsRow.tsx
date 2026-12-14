import { Book, ChevronRight, FolderOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import styles from './today.module.css';

export interface TodayRecordsRowProps {
  onOpenMemory: () => void;
  onOpenFiles: () => void;
}

/**
 * "On record": the workspace's memory (Knowledge Hub) and its files, one tap
 * from home instead of buried behind chat-dock icon buttons.
 */
export function TodayRecordsRow({ onOpenMemory, onOpenFiles }: TodayRecordsRowProps) {
  const { t } = useTranslation('home');

  return (
    <section className={styles.recordsGrid} aria-label={t('records.ariaLabel')}>
      <button type="button" className={styles.record} onClick={onOpenMemory}>
        <span className={styles.recordIco} aria-hidden="true">
          <Book size={19} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <p className={styles.recordTitle}>{t('records.memoryTitle')}</p>
          <p className={styles.recordSub}>{t('records.memoryBody')}</p>
        </span>
        <ChevronRight size={15} aria-hidden="true" style={{ color: 'var(--td-muted)' }} />
      </button>
      <button type="button" className={styles.record} onClick={onOpenFiles}>
        <span className={styles.recordIco} aria-hidden="true">
          <FolderOpen size={19} />
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <p className={styles.recordTitle}>{t('records.filesTitle')}</p>
          <p className={styles.recordSub}>{t('records.filesBody')}</p>
        </span>
        <ChevronRight size={15} aria-hidden="true" style={{ color: 'var(--td-muted)' }} />
      </button>
    </section>
  );
}
