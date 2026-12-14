import React from 'react';
import { ArrowUpRight, Eye, EyeOff, Send } from 'lucide-react';
import {
  CARD_SIZE_SPANS,
  DISCIPLINE_AUTHORITY_LABELS,
  resolveCardAuthority,
  type CardSizeSpan,
  type CatalogIconName,
  type StakeholderCardDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import type { CardStale } from '../grid/CardFrame';
import type { CardPopupFilter } from '../grid/cardCapture';
import { StencilFace } from '../grid/stencils';
import { CATALOG_ICON_MAP, iconForStakeholderCard } from './stakeholderCardIcons';
import {
  StakeholderCardStateFrame,
  resolveCardStaleNotice,
  resolveStakeholderCardState,
} from './StakeholderCardStateFrame';
import {
  adaptStakeholderCardToCardStencil,
  chartTestIdForStakeholderData,
  stencilSlotForStakeholderCard,
} from './stakeholderStencilAdapter';
import type {
  StakeholderCardCitationSpec,
  StakeholderCardResolvedData,
} from './useStakeholderRoomData';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';

export { CATALOG_ICON_MAP, iconForStakeholderCard };

const styles = { ...gridStyles, ...inspStyles };
const CONTROL = 'button, a, input, select, textarea, [role="button"]';

const SPAN_CLASS_MAP: Readonly<Record<CardSizeSpan, string>> = {
  '1x1': styles.span1x1,
  '2x1': styles.span2x1,
  '2x2': styles.span2x2,
  '4x1': styles.span4x1,
};

export interface StakeholderCardFaceProps {
  card: StakeholderCardDefinition;
  roomIconName: CatalogIconName;
  sizeSpan: CardSizeSpan;
  data: StakeholderCardResolvedData;
  arranging: boolean;
  /** Optional discipline kind used to map CardPage accurately on the stencil slot. */
  kind?: WorkspaceStakeholderKind;
  /** Optional visibility posture (`full` or `summary` totals-only redaction). */
  visibility?: 'full' | 'summary';
  /** Optional stale metadata rendered as StaleNotice above the face. */
  stale?: CardStale;
  /** Optional retry callback for error state cards. */
  onRetry?: () => void;
  /** When set, shows a quiet view-only badge naming who can act on this card. */
  viewOnly?: string;
  /** Optional explicit connection posture for honest empty states. */
  connectionState?: 'connected' | 'not-connected' | 'not-recorded';
  onOpenCard: (card: StakeholderCardDefinition, target?: CardPopupFilter) => void;
  onRelayCard?: (card: StakeholderCardDefinition) => void;
  onOpenCitation: (card: StakeholderCardDefinition, citation: StakeholderCardCitationSpec) => void;
  onEmptyAction: (actionTarget: string, card: StakeholderCardDefinition) => void;
  onChangeSpan: (cardKey: string, nextSpan: CardSizeSpan) => void;
  onHideCard: (cardKey: string) => void;
}

export function StakeholderCardFace({
  card,
  roomIconName,
  sizeSpan,
  data,
  arranging,
  kind,
  visibility = 'full',
  stale,
  onRetry,
  viewOnly,
  connectionState,
  onOpenCard,
  onRelayCard,
  onOpenCitation,
  onEmptyAction,
  onChangeSpan,
  onHideCard,
}: StakeholderCardFaceProps): React.ReactElement {
  const Icon = iconForStakeholderCard(card.key, roomIconName);
  const spanClass = SPAN_CLASS_MAP[sizeSpan];
  const authority = resolveCardAuthority(card);
  const authLabel = DISCIPLINE_AUTHORITY_LABELS[authority].short;
  const isActionableAuthority = authority === 'approve' || authority === 'human_only';
  const resolvedStale = stale ?? resolveCardStaleNotice(data, undefined, onRetry ?? data.onRetry);
  const visualState = resolveStakeholderCardState({
    card,
    data,
    connectionState,
    stale: resolvedStale,
  });
  const stencil = adaptStakeholderCardToCardStencil(card, data, {
    onSetupStart: (actionTarget, targetCard) =>
      onEmptyAction(actionTarget ?? targetCard.emptyState.actionTarget, targetCard),
  });
  const stencilSlot = stencilSlotForStakeholderCard(card, sizeSpan, arranging, {
    kind,
    visibility,
  });
  const chartTestId = chartTestIdForStakeholderData(data);

  return (
    <article
      className={`${styles.card} ${spanClass}`}
      data-testid={`stakeholder-card-${card.key}`}
      data-span={sizeSpan}
      data-state={visualState}
      data-authority={authority}
      data-arranging={arranging ? 'true' : undefined}
    >
      <div className={styles.cardHeader}>
        <button
          type="button"
          className={styles.cardOpenTrigger}
          onClick={() => {
            if (!arranging) onOpenCard(card);
          }}
          aria-label={`Open ${card.title}`}
        >
          <span className={styles.cardIconTile} aria-hidden="true">
            <Icon size={15} />
          </span>
          <span className={styles.cardTitle}>{card.title}</span>
          {!arranging ? (
            <ArrowUpRight size={14} className={styles.cardOpenArrow} aria-hidden="true" />
          ) : null}
        </button>

        {arranging ? (
          <div className={styles.arrangeControls} role="group" aria-label={`Resize ${card.title}`}>
            {CARD_SIZE_SPANS.map((span) => (
              <button
                key={span}
                type="button"
                className={styles.spanBtn}
                aria-pressed={sizeSpan === span}
                data-testid={`card-span-${card.key}-${span}`}
                onClick={() => onChangeSpan(card.key, span)}
              >
                {span}
              </button>
            ))}
            <button
              type="button"
              className={styles.spanBtn}
              aria-label={`Hide ${card.title}`}
              data-testid={`card-hide-${card.key}`}
              onClick={() => onHideCard(card.key)}
            >
              <EyeOff size={12} aria-hidden="true" />
            </button>
          </div>
        ) : onRelayCard ? (
          <button
            type="button"
            className={styles.relayQuickBtn}
            aria-label={`Share ${card.title}`}
            data-testid={`relay-card-${card.key}`}
            onClick={() => onRelayCard(card)}
          >
            <Send size={11} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <StakeholderCardStateFrame
        card={card}
        data={data}
        visualState={visualState}
        stale={resolvedStale}
        onRetry={onRetry}
      >
        <div
          className={styles.cardBodyButton}
          data-stencil-kind={stencil.kind}
          data-testid={chartTestId}
          onClick={(e) => {
            if (!arranging && !(e.target as Element | null)?.closest(CONTROL)) {
              onOpenCard(card);
            }
          }}
          onKeyDown={(e) => {
            if (
              !arranging &&
              e.target === e.currentTarget &&
              (e.key === 'Enter' || e.key === ' ')
            ) {
              e.preventDefault();
              onOpenCard(card);
            }
          }}
        >
          <StencilFace
            stencil={stencil}
            slot={stencilSlot}
            icon={Icon}
            stale={Boolean(resolvedStale)}
            open={arranging ? undefined : (target) => onOpenCard(card, target)}
          />
        </div>
      </StakeholderCardStateFrame>

      <footer className={styles.cardFooter}>
        <button
          type="button"
          className={`${styles.provenanceBtn} ${styles.quietProvenancePill}`}
          data-testid={`provenance-badge-${card.key}`}
          onClick={() => onOpenCitation(card, data.citation)}
        >
          <span className={styles.provenanceDot} aria-hidden="true" />
          <span>{data.provenanceBadge}</span>
        </button>
        <div className={styles.cardFooterRight}>
          {viewOnly ? (
            <span
              className={styles.viewOnlyBadge}
              data-testid={`view-only-badge-${card.key}`}
              title={`View only. ${viewOnly} can act on this.`}
            >
              <Eye size={12} aria-hidden="true" />
              <span>View only</span>
            </span>
          ) : isActionableAuthority ? (
            <span
              className={styles.authorityBadge}
              data-authority={authority}
              data-testid={`authority-badge-${card.key}`}
            >
              {authLabel}
            </span>
          ) : null}
          {arranging ? (
            <span className={styles.spanLabel} data-testid={`span-label-${card.key}`}>
              {sizeSpan}
            </span>
          ) : null}
        </div>
      </footer>
    </article>
  );
}
