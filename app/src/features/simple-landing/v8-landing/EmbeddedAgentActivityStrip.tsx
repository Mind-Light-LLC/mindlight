import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Bot } from 'lucide-react';
import type { RoomAgentWorker } from './stakeholderAgentActivity';

export interface EmbeddedAgentActivityStripProps {
  worker: RoomAgentWorker;
  accent: string;
  onJumpToSiblingRoom?: (roomIdx: number) => void;
}

export function EmbeddedAgentActivityStrip({
  worker,
  accent,
  onJumpToSiblingRoom,
}: EmbeddedAgentActivityStripProps): React.ReactElement {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    setStepIdx(0);
    if (worker.steps.length <= 1) return undefined;
    const id = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % worker.steps.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, [worker]);

  const currentStep = worker.steps[stepIdx % worker.steps.length] ?? worker.steps[0] ?? '';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="embedded-agent-activity-strip"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px 14px',
        padding: '8px 12px',
        margin: '0 0 10px',
        borderRadius: 12,
        border: `1px solid ${accent}38`,
        background: `color-mix(in srgb, ${accent} 9%, #ffffff)`,
        color: '#09090b',
        fontSize: 11.5,
        lineHeight: 1.35,
      }}
    >
      <div
        style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: '1 1 260px' }}
      >
        <span
          aria-hidden="true"
          style={{
            width: 22,
            height: 22,
            borderRadius: 999,
            background: `${accent}22`,
            color: accent,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Bot size={13} />
        </span>
        <div style={{ minWidth: 0 }}>
          <span style={{ fontWeight: 800, color: accent }}>{worker.agentName}</span>
          <span style={{ color: '#52525b', margin: '0 6px' }}>·</span>
          <span style={{ fontWeight: 600, color: '#18181b' }}>{currentStep}</span>
        </div>
      </div>

      <button
        type="button"
        data-testid="embedded-sibling-agent-jump"
        onClick={() => onJumpToSiblingRoom?.(worker.siblingRoomIdx)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '4px 10px',
          borderRadius: 999,
          border: '1px solid rgba(24, 24, 27, 0.14)',
          background: '#ffffff',
          color: '#18181b',
          fontSize: 11,
          fontWeight: 700,
          cursor: 'pointer',
          flexShrink: 0,
          maxWidth: '100%',
        }}
        title={`Jump to ${worker.siblingRoomLabel}: ${worker.siblingAction}`}
      >
        <span
          aria-hidden="true"
          style={{
            width: 6,
            height: 6,
            borderRadius: 999,
            background: '#16a34a',
            flexShrink: 0,
          }}
        />
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          Also running in {worker.siblingRoomLabel}: {worker.siblingAction}
        </span>
        <ArrowUpRight size={12} aria-hidden="true" style={{ flexShrink: 0 }} />
      </button>
    </div>
  );
}
