import React from 'react';
import TypewriterText from '../TypewriterText';
import type { PhilCitation, PhilProseBlock as PhilProseBlockData } from '@/types/philEnvelope';
import { renderStreamingText, renderText } from '../phil-chat-messages/renderText';
import { philAssistantMessageTextStyle } from '../../constants/philChatAssistantTypography';
import { PhilBlockCitations } from './PhilBlockCitations';

/**
 * Prose block: renders `markdown` through the EXISTING `renderText` helper (the
 * single DOMPurify-sanitized markdown subset, ALLOWED_TAGS / ALLOWED_ATTR). No new
 * markdown engine, no second unsanitized path. Any `block.citations` render below
 * the prose as `PhilCitationPill` rows. Founder owns the final look; this is a
 * minimal, token-aligned container.
 */
export interface PhilProseBlockProps {
  block: PhilProseBlockData;
  /** Citations channel: navigate to a citation's source tab (see `PhilBlockContext`). */
  onCitationActivate?: (citation: PhilCitation) => void;
  showCitations?: boolean;
  streamProse?: boolean;
  onStreamProseComplete?: () => void;
  'data-testid'?: string;
}

/**
 * Phil's prose reads identically before and after the turn finalizes. The live
 * row paints through `philAssistantMessageTextStyle`; at finalize the v3 mapper
 * fills `blocks`, that row is suppressed, and the SAME prose re-renders here. A
 * local type scale made the answer jump from the Fraunces serif to a 0.86rem
 * sans the instant streaming ended, so this shares the one constant rather than
 * restating it. Restating the size here is what caused that jump, which is why
 * the numbers live in the constant alone. (The old hard-coded `#1c1917` also
 * ignored the theme token and stayed near-black in dark mode.)
 */
const proseStyle: React.CSSProperties = { ...philAssistantMessageTextStyle };

export function PhilProseBlock({
  block,
  onCitationActivate,
  showCitations = true,
  streamProse = false,
  onStreamProseComplete,
  'data-testid': testId = 'phil-block-prose',
}: PhilProseBlockProps) {
  return (
    <div style={proseStyle} data-testid={testId} data-block-kind="prose">
      {streamProse ? (
        <TypewriterText
          text={block.markdown}
          renderer={renderStreamingText}
          speed={8}
          onComplete={onStreamProseComplete}
        />
      ) : (
        renderText(block.markdown)
      )}
      {showCitations ? (
        <PhilBlockCitations citations={block.citations} onCitationActivate={onCitationActivate} />
      ) : null}
    </div>
  );
}
