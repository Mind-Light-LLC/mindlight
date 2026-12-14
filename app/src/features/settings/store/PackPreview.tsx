import React, { type CSSProperties } from 'react';
import {
  ChartColumn,
  DollarSign,
  FileSpreadsheet,
  List,
  Lock,
  type LucideIcon,
} from 'lucide-react';
import { PackShapeCard, type PackShapeKind } from '@components/ui/PackShapeCard';
import { WorkspaceMark } from '@components/ui/WorkspaceMark';
import { customWorkspaceRailVars, workspaceColorById } from '@lib/workspaceVisualIdentity';
import { describePreviewFootnote, describePreviewSub } from './storeSharingCopy';
import type { PackCardIconKey, PackFace, StorePublishReview } from './storeSharingTypes';
import styles from './storeSharing.module.css';

export interface PackPreviewProps {
  review: Pick<
    StorePublishReview,
    'packName' | 'accentLabel' | 'audienceLabel' | 'cards' | 'listName' | 'listFields'
  >;
  iconId: string;
  colorId: string;
}

const CARD_ICONS: Readonly<Record<PackCardIconKey, LucideIcon>> = {
  'chart-column': ChartColumn,
  list: List,
  'dollar-sign': DollarSign,
};

function faceToShapeKind(face: PackFace): PackShapeKind {
  switch (face.kind) {
    case 'stage_bars':
      return 'funnel';
    case 'column_bars':
      return 'bars';
    case 'table_rows':
      return 'table';
    case 'meter_bars':
      return 'meters';
  }
}

export const PackPreview: React.FC<PackPreviewProps> = ({ review, iconId, colorId }) => {
  const color = workspaceColorById(colorId);
  const accentVars = customWorkspaceRailVars(color.id, false) as CSSProperties;
  const cardTitles = review.cards.map((card) => card.title).join(', ');
  const fieldLabels = review.listFields.map((field) => field.label).join(', ');
  const summary = `Preview: ${review.packName}. ${review.cards.length} cards: ${cardTitles}. List ${review.listName} with fields ${fieldLabels}.`;

  return (
    <div role="group" aria-label="Pack preview" className={styles.previewBox} style={accentVars}>
      <span className={styles.srOnly}>{summary}</span>

      <div className={styles.previewHead}>
        <WorkspaceMark iconId={iconId} colorId={colorId} size={36} />
        <div className={styles.previewHeadText}>
          <h4 className={styles.previewName}>{review.packName}</h4>
          <p className={styles.previewSub}>
            {describePreviewSub(review.accentLabel, review.cards.length, 1)}
          </p>
        </div>
        <span className={styles.audienceTag}>{review.audienceLabel}</span>
      </div>

      <div aria-hidden="true" className={styles.miniCardGrid}>
        {review.cards.map((card) => (
          <PackShapeCard
            key={card.id}
            kind={faceToShapeKind(card.face)}
            colorId={colorId}
            variant="card"
            title={card.title}
            sourceLabel={card.sourceLabel}
            icon={CARD_ICONS[card.iconKey]}
          />
        ))}
      </div>

      <div className={styles.fieldsBlock}>
        <div className={styles.fieldsHeading}>
          <FileSpreadsheet size={12} aria-hidden="true" />
          <span>{`${review.listName} list fields`}</span>
        </div>
        <div className={styles.chipList}>
          {review.listFields.map((field) => (
            <span key={field.label} className={styles.fieldChip}>
              <span>{field.label}</span>
              {field.restrictedTo ? (
                <span className={styles.restrictedBadge}>
                  <Lock size={9} strokeWidth={2.4} aria-hidden="true" />
                  <span>{field.restrictedTo}</span>
                </span>
              ) : null}
            </span>
          ))}
        </div>
      </div>

      <p className={styles.previewFootnote}>{describePreviewFootnote(review.listName)}</p>
    </div>
  );
};
