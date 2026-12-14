import React from 'react';
import { PhilComposerContextBar } from './PhilComposerContextBar';
import type { PhilCanvasEntity } from '../types';

export type PhilComposerTopRowProps = {
  readOnly: boolean;
  activePhilModeKey: string | null | undefined;
  lastUserMessageText: string | null | undefined;
  input: string;
  activeSelections: PhilCanvasEntity[];
};

export function PhilComposerTopRow({
  readOnly: _readOnly,
  activeSelections,
}: PhilComposerTopRowProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '0.5rem',
        marginBottom: '0.35rem',
        flexWrap: 'wrap',
      }}
    >
      <PhilComposerContextBar entities={activeSelections} />
    </div>
  );
}
