import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { IconButton } from '@components/ui/IconButton';
import { CANNOT_SHOW_LABEL, type PreviewCardRow } from './workspacePreviewModel';
import styles from './philWorkspacePreview.module.css';

/**
 * The starter cards of a previewed workspace, in the order they will sit on the
 * page. Each row names the card, its face and where its data comes from. A card
 * with no data source is greyed and labelled "Can't show yet"; it is never
 * created. While the person is changing cards, each row can move up or down or
 * be removed. Names and settings only: a preview carries no row values.
 */
export interface PreviewCardListProps {
  cards: PreviewCardRow[];
  editing: boolean;
  onMove: (key: string, step: -1 | 1) => void;
  onRemove: (key: string) => void;
}

export function PreviewCardList({ cards, editing, onMove, onRemove }: PreviewCardListProps) {
  if (cards.length === 0) {
    return (
      <p className={styles.empty} data-testid="workspace-preview-no-cards">
        No starter cards. The page starts empty and you can add cards later.
      </p>
    );
  }
  return (
    <ol className={styles.cards} aria-label="Starter cards">
      {cards.map((card, index) => (
        <li
          key={card.key}
          className={styles.cardRow}
          data-ready={card.ready ? 'true' : 'false'}
          data-testid="workspace-preview-card"
        >
          <div className={styles.cardText}>
            <span className={styles.cardTitle}>{card.title}</span>
            <span className={styles.cardMeta}>
              {card.ready ? (
                <>
                  {card.face ? <span>{card.face}</span> : null}
                  <span className={styles.sourceTag}>{card.sourceLabel}</span>
                </>
              ) : (
                <span className={styles.cannotShow} title={card.reason ?? undefined}>
                  {CANNOT_SHOW_LABEL}
                </span>
              )}
            </span>
          </div>
          {editing ? (
            <div className={styles.rowControls}>
              <IconButton
                icon={ChevronUp}
                size="xs"
                variant="ghost"
                aria-label={`Move ${card.title} up`}
                disabled={index === 0}
                onClick={() => onMove(card.key, -1)}
              />
              <IconButton
                icon={ChevronDown}
                size="xs"
                variant="ghost"
                aria-label={`Move ${card.title} down`}
                disabled={index === cards.length - 1}
                onClick={() => onMove(card.key, 1)}
              />
              <IconButton
                icon={X}
                size="xs"
                variant="ghost"
                aria-label={`Remove ${card.title}`}
                onClick={() => onRemove(card.key)}
              />
            </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
