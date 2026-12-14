import React from 'react';
import type {
  CatalogIconName,
  CardSizeSpan,
  ResolvedRoomCard,
  StakeholderCardDefinition,
  WorkspaceStakeholderKind,
} from '@api';
import type { StakeholderPhilBridgeValue } from '@features/phil';
import type { CardPopupFilter } from '../grid/cardCapture';
import { StakeholderCardFace } from './StakeholderCardFace';
import { resolveCardStaleNotice } from './StakeholderCardStateFrame';
import type { SideInspectorTab } from './StakeholderSideInspector';
import { StakeholderEmptyWorkspaceWell } from './StakeholderSurfaceModals';
import {
  deriveStakeholderCardData,
  type StakeholderRoomLiveBundle,
} from './useStakeholderRoomData';
import gridStyles from './stakeholderGrid.module.css';

export interface StakeholderCardGridListProps {
  readonly kind: WorkspaceStakeholderKind;
  readonly roomLabel: string;
  readonly roomIconName: CatalogIconName;
  readonly emptyByPolicy: boolean;
  readonly visibleCards: readonly ResolvedRoomCard[];
  readonly bundle: StakeholderRoomLiveBundle;
  readonly latestRecordUpdatedAtIso?: string;
  readonly arranging: boolean;
  readonly philBridge: StakeholderPhilBridgeValue;
  readonly onReload: () => void;
  readonly onOpenInspector: (
    cardKey: string,
    tab: SideInspectorTab,
    target?: CardPopupFilter,
  ) => void;
  readonly onEmptyAction: (actionTarget: string, card: StakeholderCardDefinition) => void;
  readonly onChangeSpan: (cardKey: string, span: CardSizeSpan) => void;
  readonly onHideCard: (cardKey: string) => void;
}

export function StakeholderCardGridList(props: StakeholderCardGridListProps): React.ReactElement {
  return (
    <div className={gridStyles.grid} data-testid="stakeholder-card-grid">
      {props.emptyByPolicy && props.visibleCards.length === 0 ? (
        <StakeholderEmptyWorkspaceWell roomLabel={props.roomLabel} />
      ) : (
        props.visibleCards.map((item) => {
          const cardData = deriveStakeholderCardData(item.definition, props.bundle);
          return (
            <StakeholderCardFace
              key={item.definition.key}
              card={item.definition}
              kind={props.kind}
              roomIconName={props.roomIconName}
              sizeSpan={item.sizeSpan}
              data={cardData}
              stale={resolveCardStaleNotice(
                cardData,
                props.latestRecordUpdatedAtIso ?? props.bundle.latestRecordUpdatedAtIso,
                props.onReload,
              )}
              onRetry={props.onReload}
              arranging={props.arranging}
              onOpenCard={(c, target) => props.onOpenInspector(c.key, 'records', target)}
              onRelayCard={(c) => props.onOpenInspector(c.key, 'relay')}
              onOpenCitation={(_c, cit) =>
                props.philBridge.openPhilCitation(
                  cit.citationToken,
                  cit.tableName,
                  cit.fields,
                  cit.syncedAtIso,
                )
              }
              onEmptyAction={props.onEmptyAction}
              onChangeSpan={props.onChangeSpan}
              onHideCard={props.onHideCard}
            />
          );
        })
      )}
    </div>
  );
}
