/**
 * The gallery sheet (spec.md, "The grid"): the cards a page can show that are not on it,
 * each with its title, icon and page colour, on the repo's own `GlassSheet`. A tile is a
 * button: a click, Enter or Space adds the card after the others and the page gives it
 * focus. A tile can also be dragged onto the grid; the sheet closes as the tile is picked
 * up so the grid is in reach, and the grid places the card under the pointer. The sheet
 * is drawn inside the grid's drag context, which is why `CardGrid` takes it as a prop.
 */
import type { CSSProperties } from 'react';
import { useDndMonitor, useDraggable } from '@dnd-kit/core';
import { Plus, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { GlassSheet } from '@components/ui/glass';
import { IconButton } from '@components/ui/IconButton';
import { tint } from '@styles/tokens';
import { metaStyle, titleStyle } from '../widgetCardStyles';
import { pageAccent } from './CardFrame';
import { galleryDragId, galleryKeyOf } from './gridHooks';
import type { CardDefinition, CardPage } from './gridTypes';
import styles from './cardGrid.module.css';

/** One card the gallery offers: the key it would be saved under, its definition and icon. */
export interface GalleryCard {
  key: string;
  card: CardDefinition;
  icon: LucideIcon;
}

export interface CardGalleryProps {
  open: boolean;
  onClose: () => void;
  /** The page the gallery belongs to, so a borrowed card can say where it is from. */
  page: CardPage;
  /** The cards not on the page that this person may see, in catalog order. */
  cards: readonly GalleryCard[];
  /** Puts a card on the page, after the others. */
  onAdd: (key: string) => void;
}

const PAGE_NAME: Record<CardPage, string> = {
  home: 'Home',
  finances: 'Finances',
  grants: 'Grants',
  donors: 'Donors',
  programs: 'Programs',
  events: 'Events',
  campaigns: 'Campaigns',
  team: 'Team',
  'team-chat': 'Team Chat',
  cases: 'Cases',
  verification: 'Compliance',
  auditing: 'Auditing',
};

interface TileProps {
  entry: GalleryCard;
  page: CardPage;
  onAdd: (key: string) => void;
}

function GalleryTile({ entry, page, onAdd }: TileProps) {
  const { key, card, icon: Icon } = entry;
  const { setNodeRef, listeners } = useDraggable({ id: galleryDragId(key) });
  // The pointer drags the tile; the keyboard adds the card, so the tile stays a plain
  // button and dnd kit's own key handling is left off it.
  const { onKeyDown: _keys, ...pointer } = listeners ?? {};
  const accent = pageAccent(card.page);
  const from = card.page === page ? null : `From ${PAGE_NAME[card.page]}`;
  return (
    <li role="listitem">
      <button
        ref={setNodeRef}
        type="button"
        className={styles.galleryTile}
        data-page={card.page}
        style={{ '--card-tint': tint(accent, 0.16), '--card-accent': accent } as CSSProperties}
        aria-label={`Add ${card.title}${from ? `, ${from.toLowerCase()}` : ''}`}
        onClick={() => onAdd(key)}
        {...pointer}
      >
        <span className={styles.handle}>
          <span className={styles.tile} aria-hidden="true">
            <Icon size={15} />
          </span>
          <span className={styles.name} style={titleStyle}>
            {card.title}
          </span>
          <Plus size={15} aria-hidden="true" className={styles.galleryPlus} />
        </span>
        <span className={styles.galleryMeta} style={metaStyle}>
          {from ?? (card.fixed ? 'One size' : 'Resizes from the corner')}
        </span>
      </button>
    </li>
  );
}

export function CardGallery({ open, onClose, page, cards, onAdd }: CardGalleryProps) {
  // A tile picked up by the pointer closes the sheet, so the grid is there to drop it on.
  useDndMonitor({
    onDragStart: ({ active }) => {
      if (galleryKeyOf(active.id)) onClose();
    },
  });
  return (
    <GlassSheet
      open={open}
      onClose={onClose}
      side="bottom"
      aria-label="Add a card"
      data-testid="card-gallery"
    >
      {/* The sheet is a portal: scene-native, so the tiles take the scene's own tokens. */}
      <div className={styles.gallery} data-scene-native="true">
        <div className={styles.galleryHead}>
          <div>
            <h2 className={styles.galleryTitle} style={titleStyle}>
              Add a card
            </h2>
            <p className={styles.note}>
              Choose a card to put it on the page, or drag it to where you want it.
            </p>
          </div>
          <IconButton icon={X} aria-label="Close" variant="ghost" size="sm" onClick={onClose} />
        </div>
        {cards.length === 0 ? (
          <p className={styles.note}>Every card is already on this page.</p>
        ) : (
          <ul className={styles.galleryTiles} aria-label="Cards not on this page">
            {cards.map((entry) => (
              <GalleryTile key={entry.key} entry={entry} page={page} onAdd={onAdd} />
            ))}
          </ul>
        )}
      </div>
    </GlassSheet>
  );
}
