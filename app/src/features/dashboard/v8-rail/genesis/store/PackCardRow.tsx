import { PackShapeCard } from '@components/ui/PackShapeCard';
import { StatusPill } from '@components/ui/StatusPill';
import { RECORD_SET_LABEL, type PackCard } from './packModel';
import { packCardIcon } from './packIcons';
import styles from './storePane.module.css';

export interface PackCardRowProps {
  card: PackCard;
  colorId: string;
  listTitleByKey: ReadonlyMap<string, string>;
  expanded?: boolean;
}

export function PackCardRow({ card, colorId, listTitleByKey, expanded = false }: PackCardRowProps) {
  const Icon = packCardIcon(card.iconId);
  const readsLabel =
    card.reads.kind === 'list'
      ? (listTitleByKey.get(card.reads.listKey) ?? card.reads.listKey)
      : RECORD_SET_LABEL[card.reads.recordSet];
  const shapeLine = `${card.shape}, reads ${readsLabel}`;
  const sizeLabel = `${card.size.colSpan}x${card.size.rowSpan}`;

  if (expanded) {
    return (
      <li className={styles.expandedCardItem}>
        <PackShapeCard
          kind={card.mark}
          colorId={colorId}
          variant="card"
          title={card.title}
          sourceLabel={`Reads ${readsLabel}`}
          icon={Icon}
        />
        <div className={styles.expandedCardMeta}>
          <span className={styles.cardShape}>{shapeLine}</span>
          <StatusPill tone="neutral" size="sm">
            {sizeLabel}
          </StatusPill>
        </div>
      </li>
    );
  }

  return (
    <li className={styles.cardRow}>
      <PackShapeCard kind={card.mark} colorId={colorId} variant="thumb" />
      <div className={styles.cardRowMain}>
        <div className={styles.cardRowHead}>
          <span className={styles.cardIconTile} aria-hidden="true">
            <Icon size={11} aria-hidden="true" />
          </span>
          <span className={styles.cardTitle}>{card.title}</span>
        </div>
        <span className={styles.cardShape}>{shapeLine}</span>
      </div>
      <StatusPill tone="neutral" size="sm">
        {sizeLabel}
      </StatusPill>
    </li>
  );
}
