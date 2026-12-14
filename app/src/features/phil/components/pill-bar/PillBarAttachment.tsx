import { FileText, Image as ImageIcon, X } from 'lucide-react';
import { attachmentMeta } from './pillBarCopy';
import styles from './pillBar.module.css';

/**
 * The file picked on the bar, shown inside it before anything is sent: a
 * tinted icon tile, the name, its type and size, and a remove control.
 */
export function PillBarAttachment({ file, onRemove }: { file: File; onRemove: () => void }) {
  const isImage = file.type.startsWith('image/');
  const Icon = isImage ? ImageIcon : FileText;
  return (
    <div className={styles.attachment} data-testid="phil-island-attachment">
      <span className={styles.attachmentTile} aria-hidden="true">
        <Icon size={17} />
      </span>
      <span className={styles.attachmentText}>
        <span className={styles.attachmentName}>{file.name}</span>
        <span className={styles.attachmentMeta}>{attachmentMeta(file)}</span>
      </span>
      <button
        type="button"
        className={styles.attachmentRemove}
        onClick={onRemove}
        aria-label={`Remove ${file.name}`}
        title="Remove"
      >
        <X size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
