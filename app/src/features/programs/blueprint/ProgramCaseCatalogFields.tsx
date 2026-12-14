import React from 'react';
import { controlFieldStyle, controlInputStyle, controlLabelStyle } from '@features/creation-studio';
import { GlassButton } from '@components/ui/glass';

export function ProgramCaseCatalogFields({
  stageCount,
  stageLabel,
  setStageLabel,
  onAddStage,
  serviceCount,
  serviceLabel,
  setServiceLabel,
  serviceUnit,
  setServiceUnit,
  onAddService,
}: {
  stageCount: number;
  stageLabel: string;
  setStageLabel: (_v: string) => void;
  onAddStage: () => void;
  serviceCount: number;
  serviceLabel: string;
  setServiceLabel: (_v: string) => void;
  serviceUnit: string;
  setServiceUnit: (_v: string) => void;
  onAddService: () => void;
}): JSX.Element {
  return (
    <>
      <div style={controlFieldStyle}>
        <label htmlFor="case-new-stage" style={controlLabelStyle}>
          New stage label ({stageCount} set)
        </label>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <input
            id="case-new-stage"
            type="text"
            value={stageLabel}
            onChange={(e) => setStageLabel(e.target.value)}
            style={{ ...controlInputStyle, flex: 1 }}
          />
          <GlassButton type="button" size="sm" tone="clear" onClick={onAddStage}>
            Add stage
          </GlassButton>
        </div>
      </div>

      <div style={controlFieldStyle}>
        <span style={controlLabelStyle}>Services delivered ({serviceCount})</span>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr auto', gap: '0.45rem' }}>
          <div>
            <label htmlFor="case-new-service" style={controlLabelStyle}>
              New service name
            </label>
            <input
              id="case-new-service"
              type="text"
              value={serviceLabel}
              onChange={(e) => setServiceLabel(e.target.value)}
              style={controlInputStyle}
            />
          </div>
          <div>
            <label htmlFor="case-new-service-unit" style={controlLabelStyle}>
              Service unit
            </label>
            <input
              id="case-new-service-unit"
              type="text"
              value={serviceUnit}
              onChange={(e) => setServiceUnit(e.target.value)}
              style={controlInputStyle}
            />
          </div>
          <div style={{ alignSelf: 'end' }}>
            <GlassButton type="button" size="sm" tone="clear" onClick={onAddService}>
              Add service
            </GlassButton>
          </div>
        </div>
      </div>
    </>
  );
}
