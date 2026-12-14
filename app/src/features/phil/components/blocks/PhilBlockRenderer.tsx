import React, { useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PhilBlockContext, PhilRenderableBlock } from './blockRegistry';
import { resolveBlockComponent } from './blockRegistry';

/**
 * The block render registry dispatcher. Renders an ordered `PhilBlock[]` in turn
 * order: for each block it looks the `kind` up in the registry and renders the
 * matched component, falling back to `PhilBlockUnknown` for an unrecognized kind
 * (no crash, no blank). The shared context (`onApplyActions` / `allowApply` /
 * `onNavigate` / `onCitationActivate`) is threaded to every block; the `card`
 * block consumes the apply and navigate props, and the four presentational kinds
 * consume `onCitationActivate` to make their per-block citation pills navigate.
 *
 * Backwards-compatible by omission: the message body only mounts this when
 * `blocks` is a non-empty array, so an absent / empty list renders the legacy
 * `text` + `cards` path untouched. An empty list passed here renders nothing.
 */
export interface PhilBlockRendererProps extends PhilBlockContext {
  blocks: PhilRenderableBlock[];
  'data-testid'?: string;
}

/** Stable-enough key for a block in an ordered, non-reordered list. */
function blockKey(block: PhilRenderableBlock, index: number): string {
  if (block.kind === 'card') return `card:${block.card.id}:${index}`;
  return `${block.kind}:${index}`;
}

const BTN_STYLE: React.CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: '50%',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-surface)',
  color: 'var(--ml-color-text-primary)',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
};

function GrantCarousel({
  count,
  reduceMotion,
  children,
}: {
  count: number;
  reduceMotion: boolean;
  children: React.ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const scroll = (dir: -1 | 1) =>
    trackRef.current?.scrollBy?.({
      left: dir * 412,
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  return (
    <div
      role="region"
      aria-label="Matching grant opportunities"
      data-testid="phil-grant-carousel"
      style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span
          style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--ml-color-text-muted)' }}
        >
          {count} grants fit · sorted by fit
        </span>
        <div style={{ display: 'inline-flex', gap: 6 }}>
          <button
            type="button"
            aria-label="Previous grant"
            data-testid="phil-grant-carousel-prev"
            onClick={() => scroll(-1)}
            style={BTN_STYLE}
          >
            <ChevronLeft size={14} aria-hidden />
          </button>
          <button
            type="button"
            aria-label="Next grant"
            data-testid="phil-grant-carousel-next"
            onClick={() => scroll(1)}
            style={BTN_STYLE}
          >
            <ChevronRight size={14} aria-hidden />
          </button>
        </div>
      </div>
      <div
        ref={trackRef}
        data-testid="phil-grant-carousel-track"
        style={{
          display: 'grid',
          gridAutoFlow: 'column',
          gridAutoColumns: 'minmax(368px, 396px)',
          gap: 16,
          overflowX: 'auto',
          overscrollBehaviorX: 'contain',
          scrollSnapType: 'x mandatory',
        }}
      >
        {children}
      </div>
    </div>
  );
}

function wrapGrantCarousels(
  blocks: PhilRenderableBlock[],
  rendered: React.ReactNode[],
  reduceMotion: boolean,
) {
  const isGrant = (b: PhilRenderableBlock) =>
    b.kind === 'card' && b.card?.kind === 'grant_opportunity';
  const out: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length;) {
    if (isGrant(blocks[i])) {
      let j = i;
      while (j < blocks.length && isGrant(blocks[j])) j += 1;
      if (j - i >= 2) {
        out.push(
          <GrantCarousel key={`gc:${i}`} count={j - i} reduceMotion={reduceMotion}>
            {rendered.slice(i, j)}
          </GrantCarousel>,
        );
        i = j;
        continue;
      }
    }
    out.push(rendered[i]);
    i += 1;
  }
  return out;
}

export function PhilBlockRenderer({
  blocks,
  onApplyActions,
  allowApply,
  onNavigate,
  onCitationActivate,
  showCitations,
  onSetupStepAction,
  onToolInventorySubmit,
  onSaveGrantOpportunity,
  financesActions,
  streamProse,
  onStreamProseComplete,
  'data-testid': testId = 'phil-block-list',
}: PhilBlockRendererProps) {
  const reduceMotion = useReducedMotion();
  if (!Array.isArray(blocks) || blocks.length === 0) return null;
  const firstProseIdx = blocks.findIndex((b) => b.kind === 'prose');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }} data-testid={testId}>
      {wrapGrantCarousels(
        blocks,
        blocks.map((block, index) => {
          const Component = resolveBlockComponent(block);
          // Stagger each typed block in as it "settles", so a structured answer reads
          // as sections arriving in order rather than a wall appearing at once. The
          // stable key means each block animates once on mount, never on re-render.
          return (
            <motion.div
              key={blockKey(block, index)}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.32,
                ease: 'easeOut',
                delay: reduceMotion ? 0 : Math.min(index * 0.07, 0.5),
              }}
            >
              <Component
                block={block}
                onApplyActions={onApplyActions}
                allowApply={allowApply}
                onNavigate={onNavigate}
                onCitationActivate={onCitationActivate}
                showCitations={showCitations}
                onSetupStepAction={onSetupStepAction}
                onToolInventorySubmit={onToolInventorySubmit}
                onSaveGrantOpportunity={onSaveGrantOpportunity}
                financesActions={financesActions}
                streamProse={Boolean(streamProse && index === firstProseIdx)}
                onStreamProseComplete={index === firstProseIdx ? onStreamProseComplete : undefined}
              />
            </motion.div>
          );
        }),
        Boolean(reduceMotion),
      )}
    </div>
  );
}
