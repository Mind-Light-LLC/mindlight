import { neutralGlass } from '@styles/accentGlass';
import React, { useState } from 'react';
import { getPhilWorkBuilderDefinition } from '../workBuilderRegistry';
import type { PhilWorkBuilderLaunch } from '../types';
import { PhilWorkBuilderModal } from './PhilWorkBuilderModal';

type PhilWorkBuilderCtaProps = {
  launch: PhilWorkBuilderLaunch;
  nonprofitId: string | null | undefined;
  conversationId: string | null;
  userId: string | null;
  userEmail: string | null;
  userName: string | null;
  allowSubmit: boolean;
};

export function PhilWorkBuilderCta({
  launch,
  nonprofitId,
  conversationId,
  userId,
  userEmail,
  userName,
  allowSubmit,
}: PhilWorkBuilderCtaProps) {
  const [open, setOpen] = useState(() => Boolean(launch.autoOpen));
  const definition = getPhilWorkBuilderDefinition(launch.objectType);
  if (!definition) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          marginTop: '0.75rem',
          border: '1px solid rgba(139,108,47,0.28)',
          background: String(neutralGlass().background),
          color: 'var(--ml-color-text-primary, #5f4618)',
          borderRadius: 12,
          padding: '0.7rem 0.9rem',
          fontSize: '0.78rem',
          fontWeight: 900,
          cursor: 'pointer',
        }}
      >
        Open {launch.title || definition.title}
      </button>
      {open ? (
        <PhilWorkBuilderModal
          definition={definition}
          seedValues={launch.seedValues}
          nonprofitId={nonprofitId}
          conversationId={conversationId}
          userId={userId}
          userEmail={userEmail}
          userName={userName}
          allowSubmit={allowSubmit}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
