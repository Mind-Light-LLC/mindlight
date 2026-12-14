import React from 'react';
import { FileText, Loader2 } from 'lucide-react';
import { GRANT_WORKSPACE_TOKENS as T, GRANTS_ACCENT } from '../grantWorkspaceTokens';
import type { IntakeStatus } from '../../types/intake';

export interface PendingApplicationCardProps {
  /** The file the person just dropped. The only thing we truly know yet. */
  fileName: string;
  status: IntakeStatus;
}

/** What the run is doing, in the reader's terms rather than the pipeline's. */
const PHASE_LABEL: Partial<Record<IntakeStatus, string>> = {
  uploading: 'Reading the document',
  parsing: 'Pulling out the funder terms',
  writing: 'Building the workspace',
  done: 'Ready',
};

/** How far through the three real phases we are, for the hairline. */
const PHASE_STEP: Partial<Record<IntakeStatus, number>> = {
  uploading: 1,
  parsing: 2,
  writing: 3,
  done: 3,
};

const TOTAL_PHASES = 3;

/**
 * The application, before it exists.
 *
 * WHY THIS REPLACED A FLOATING PROGRESS PANEL. Intake used to narrate itself in a
 * separate strip above the board while the board stayed exactly as it was. That
 * put the thing you just made in a different place from where it was going to
 * live, so the upload read as a task running NEXT TO your work rather than as a
 * grant entering it. You also could not tell, at a glance, that your portfolio
 * was about to have one more application in it.
 *
 * The card claims the slot the real application will occupy, at the same size and
 * in the same grid, and is replaced in place when the parse lands. Nothing moves
 * on completion, which is the entire point: the row you are looking at simply
 * stops being pending.
 *
 * It is deliberately NOT clickable. There is no application id yet, so a click
 * would have nowhere to go, and a card that looks interactive and does nothing is
 * worse than one that plainly says it is still working.
 */
const PendingApplicationCard: React.FC<PendingApplicationCardProps> = ({ fileName, status }) => {
  const label = PHASE_LABEL[status] ?? 'Working on it';
  const step = PHASE_STEP[status] ?? 0;

  return (
    <div
      data-testid="pending-application-card"
      data-status={status}
      aria-live="polite"
      aria-label={`${fileName}: ${label}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: '0.75rem',
        minHeight: '11.5rem',
        padding: '1rem',
        borderRadius: '0.85rem',
        // A solid card, not a dashed placeholder: this grant is real and already
        // stored. Only its details are still arriving.
        border: `1px solid ${GRANTS_ACCENT}33`,
        background: `linear-gradient(135deg, ${GRANTS_ACCENT}0F 0%, ${GRANTS_ACCENT}07 100%)`,
        fontFamily: T.font,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', minWidth: 0 }}>
        <span
          aria-hidden
          style={{
            width: '1.9rem',
            height: '1.9rem',
            borderRadius: '0.55rem',
            flexShrink: 0,
            display: 'grid',
            placeItems: 'center',
            background: `${GRANTS_ACCENT}1A`,
            color: GRANTS_ACCENT,
          }}
        >
          <FileText size={15} />
        </span>
        <span style={{ minWidth: 0 }}>
          {/* The filename is the ONLY honest title until the parse returns one.
              Inventing a grant name here and swapping it later would be worse
              than showing the thing the person actually chose. */}
          <span
            style={{
              display: 'block',
              fontSize: '0.9rem',
              fontWeight: 650,
              color: T.ink,
              lineHeight: 1.3,
              letterSpacing: '-0.012em',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={fileName}
          >
            {fileName}
          </span>
          <span
            style={{
              display: 'block',
              fontSize: '0.74rem',
              color: T.muted,
              marginTop: '0.15rem',
            }}
          >
            Added just now
          </span>
        </span>
      </div>

      <div style={{ display: 'grid', gap: '0.45rem' }}>
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.78rem',
            fontWeight: 600,
            color: GRANTS_ACCENT,
          }}
        >
          <Loader2 size={12} className="animate-spin" aria-hidden />
          {label}
        </span>
        <div
          aria-hidden
          style={{
            height: 3,
            borderRadius: 999,
            background: `${GRANTS_ACCENT}1F`,
            overflow: 'hidden',
          }}
        >
          <div
            data-testid="pending-application-progress"
            style={{
              height: '100%',
              width: `${(step / TOTAL_PHASES) * 100}%`,
              background: GRANTS_ACCENT,
              borderRadius: 999,
              transition: 'width 0.4s cubic-bezier(0.32, 0.72, 0, 1)',
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default PendingApplicationCard;
