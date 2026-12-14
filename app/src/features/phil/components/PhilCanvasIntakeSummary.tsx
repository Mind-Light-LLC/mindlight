import React from 'react';
import { ClipboardList } from 'lucide-react';
import { getPhilDomainRegistryEntry } from '../domain/philDomainRegistry';
import type { PhilIntakeFormV1 } from '../types';
import { PhilCanvasGoToTabLink } from './PhilCanvasGoToTabLink';

const plainPreview = (text: string | undefined, max: number) => {
  if (!text) return '';
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .trim()
    .slice(0, max);
};

/** Inner content for the canvas “Guided intake” card; shell is `PanelCard` in `PhilCanvasPanel`. */
export const PhilCanvasIntakeSummary = ({ intakeForm }: { intakeForm: PhilIntakeFormV1 }) => {
  const entry = getPhilDomainRegistryEntry(intakeForm.domainKey);
  const goTabLabel = `Open ${entry?.label || intakeForm.modeKey} workspace`;

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <ClipboardList size={16} color="var(--ml-color-text-primary, #8B6C2F)" strokeWidth={2.2} />
        <div
          style={{
            fontSize: '0.95rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, #111827)',
          }}
        >
          {intakeForm.title || 'Review and submit in the thread'}
        </div>
      </div>
      {intakeForm.intro ? (
        <div
          style={{
            fontSize: '0.78rem',
            lineHeight: 1.55,
            color: 'var(--ml-color-text-muted, #5B6472)',
          }}
        >
          {plainPreview(intakeForm.intro, 240)}
        </div>
      ) : null}
      {entry?.finishHint ? (
        <div
          style={{
            fontSize: '0.72rem',
            lineHeight: 1.5,
            color: 'var(--ml-color-text-muted, #6B7280)',
          }}
        >
          After approval: {entry.finishHint}
        </div>
      ) : null}
      <div style={{ fontSize: '0.72rem', color: 'var(--ml-color-text-muted, #9CA3AF)' }}>
        Complete the form in the chat—this panel stays in sync with the latest intake card.
      </div>
      <PhilCanvasGoToTabLink modeKey={intakeForm.modeKey} label={goTabLabel} />
    </>
  );
};
