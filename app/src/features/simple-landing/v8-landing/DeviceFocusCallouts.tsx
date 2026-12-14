import React from 'react';
import type { FocusCalloutCard } from './disciplineFocusCallouts';
import focusStyles from './heroFocusStage.module.css';

export interface DeviceFocusCalloutsProps {
  callouts: ReadonlyArray<FocusCalloutCard>;
  side: 'left' | 'right';
  activeRoomIdx?: number;
  onSelectCallout?: (callout: FocusCalloutCard) => void;
}

export function DeviceFocusCallouts({
  callouts,
  side,
  activeRoomIdx,
  onSelectCallout,
}: DeviceFocusCalloutsProps): JSX.Element {
  return (
    <div
      className={`${focusStyles.calloutColumn} ${
        side === 'left' ? focusStyles.calloutColumnLeft : focusStyles.calloutColumnRight
      }`}
      data-testid={`device-focus-callouts-${side}`}
    >
      {callouts.map((card, idx) => {
        const Icon = card.icon;
        const isActive =
          typeof card.targetRoomIdx === 'number' && card.targetRoomIdx === activeRoomIdx;
        const cardStyle = {
          ['--stagger-x' as string]: `${card.staggerX}px`,
          ['--card-rot' as string]: `${card.rotateDeg}deg`,
          ...(card.accentHex ? { ['--callout-accent' as string]: card.accentHex } : {}),
          ...(card.accentRgb ? { ['--callout-rgb' as string]: card.accentRgb } : {}),
          animationDelay: `${idx * 75}ms`,
        } as React.CSSProperties;

        if (onSelectCallout && typeof card.targetRoomIdx === 'number') {
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectCallout(card)}
              style={cardStyle}
              className={`${focusStyles.calloutCard} ${focusStyles.calloutCardClickable} ${
                isActive ? focusStyles.calloutCardActive : ''
              }`}
            >
              <span className={focusStyles.calloutIconBox} aria-hidden="true">
                <Icon size={17} />
              </span>
              <span className={focusStyles.calloutTextCol}>
                <span className={focusStyles.calloutTitle}>{card.title}</span>
                <span className={focusStyles.calloutDetail}>{card.detail}</span>
              </span>
            </button>
          );
        }

        return (
          <div key={card.id} style={cardStyle} className={focusStyles.calloutCard}>
            <span className={focusStyles.calloutIconBox} aria-hidden="true">
              <Icon size={17} />
            </span>
            <span className={focusStyles.calloutTextCol}>
              <span className={focusStyles.calloutTitle}>{card.title}</span>
              <span className={focusStyles.calloutDetail}>{card.detail}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
