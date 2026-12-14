import React from 'react';
import { CheckCircle2, Loader2, AlertCircle, Clock } from 'lucide-react';
import type { StatusPillProps } from './types';

const StatusPill = ({ saveError, isSaving, lastSaved }: StatusPillProps) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.3rem',
      padding: '0.3rem 0.6rem',
      borderRadius: '7px',
      background: saveError
        ? 'rgba(239,68,68,0.08)'
        : isSaving
          ? 'rgba(59,130,246,0.08)'
          : lastSaved
            ? 'rgba(34,197,94,0.08)'
            : 'rgba(0,0,0,0.03)',
      fontSize: '0.68rem',
      fontWeight: '600',
      color: saveError ? '#ef4444' : isSaving ? '#3b82f6' : lastSaved ? '#22c55e' : '#999',
      flexShrink: 0,
    }}
  >
    {saveError ? (
      <>
        <AlertCircle size={11} /> Error
      </>
    ) : isSaving ? (
      <>
        <Loader2 size={11} style={{ animation: 'cdeSpin 1s linear infinite' }} /> Saving…
      </>
    ) : lastSaved ? (
      <>
        <CheckCircle2 size={11} /> Saved{' '}
        {lastSaved.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </>
    ) : (
      <>
        <Clock size={11} /> Not saved
      </>
    )}
  </div>
);

export default StatusPill;
