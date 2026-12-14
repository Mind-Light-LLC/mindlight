import { useCallback, useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import {
  useEscapeToClose,
  useModalDepth,
  useOverlayStack,
} from '@components/ui/modal/useModalContract';
import { useDevice } from '@contexts/DeviceContext';
import styles from '../DiscoveryMap.module.css';
import { useMapFirstOpenTour } from '../hooks/useMapFirstOpenTour';
import { dispatchMapUiAction } from '../utils/mapUiActionBus';
import { DISCOVERY_TOUR_PROMPTS } from '../utils/discoveryTourPrompts';

const TOUR_STEPS = [
  {
    id: 'search',
    title: 'Search for what you care about',
    body:
      'Say it in your own words. The map matches what organizations actually do, ' +
      'not just their names, so a need works as well as a cause. Try one and see ' +
      'the map answer behind this card:',
  },
  {
    id: 'markers',
    title: 'Tap a marker to see who they are',
    body: 'Every pin is a real nonprofit. Tap one for its mission, programs, location, and verification status.',
  },
  {
    id: 'filters',
    title: 'Narrow it down with filters',
    body: 'Filter by cause, organization type, or size in the left panel to focus the map on what matters to you.',
  },
  {
    id: 'modes',
    title: 'Switch how you explore',
    body: 'Discover browses every organization. Events shows what is happening right now.',
  },
] as const;

/**
 * Centered, non-blocking "quick tour" card shown once (per account, or once
 * per anonymous browser) the first time /map opens, and replayable afterwards
 * from a small glass pill. The map underneath stays fully live: this wrapper
 * is pointer-events: none and only the card itself (pointer-events: auto)
 * captures clicks, so search, filters, and markers remain usable while the
 * tour is up. Non-modal by design (role="dialog" without aria-modal, no focus
 * trap) for the same reason.
 *
 * The card does not merely describe the map, it DRIVES it: the example prompt
 * chips dispatch real `search` actions through the map UI action bus (the same
 * channel the voice agent and LAM map_control use), so the visitor sees the
 * actual pins filter to their tap while the tour narrates. Every prompt in the
 * chip row is verified live (see discoveryTourPrompts.ts).
 *
 * While a search is active (a chip was tapped, or the visitor typed into the
 * real pill through the card), the card DOCKS to the bottom-right, compact and
 * without its illustration, so the results dropdown and the answering map are
 * never fought over by the thing narrating them. Found on the first prod
 * walkthrough 2026-08-17: the centered card and the results list occupied the
 * same middle of the screen.
 *
 * Since 2026-09-02 (D1.1c) the card composes the two halves of the Modal
 * contract that apply to a non-modal overlay: it registers on the overlay
 * stack and takes Escape through `useEscapeToClose`, so Escape closes the
 * topmost overlay only (a sheet raised over the map takes it first) instead of
 * a private window listener. The focus trap and the scroll lock are
 * deliberately not composed: the map behind the card must stay live and
 * reachable, which is the whole point of the card.
 */
export function DiscoveryMapFirstOpenTour({ searchActive = false }: { searchActive?: boolean }) {
  const { shouldShow, dismiss } = useMapFirstOpenTour();
  const { shouldReduceMotion } = useDevice();
  const [stepIndex, setStepIndex] = useState(0);
  const [replayOpen, setReplayOpen] = useState(false);
  const [triedPrompt, setTriedPrompt] = useState<string | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  const open = shouldShow || replayOpen;

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  const close = useCallback(() => {
    if (shouldShow) dismiss();
    setReplayOpen(false);
    setStepIndex(0);
  }, [shouldShow, dismiss]);

  const depth = useModalDepth();
  const overlayId = useOverlayStack(open, depth);
  useEscapeToClose(open, overlayId, close, true);

  if (!open) {
    return (
      <div className={styles.mapTourReplayWrap}>
        <button
          type="button"
          className={`${styles.mapTourReplay} discoveryGlassPanel discoveryGlassPill`}
          onClick={() => {
            setStepIndex(0);
            setReplayOpen(true);
          }}
          aria-label="Replay the map tour"
        >
          <HelpCircle size={14} aria-hidden />
          <span>Map tour</span>
        </button>
      </div>
    );
  }

  const step = TOUR_STEPS[stepIndex];
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  const goNext = () => {
    if (isLast) {
      close();
      return;
    }
    setStepIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
  };
  const goBack = () => setStepIndex((i) => Math.max(0, i - 1));

  const tryPrompt = (query: string) => {
    dispatchMapUiAction({ type: 'search', query });
    setTriedPrompt(query);
  };

  const clearTriedPrompt = () => {
    dispatchMapUiAction({ type: 'reset' });
    setTriedPrompt(null);
  };

  return (
    <div className={`${styles.mapTourWrap} ${searchActive ? styles.mapTourWrapDocked : ''}`}>
      <div
        className={`${styles.mapTourCard} discoveryGlassPanel`}
        role="dialog"
        aria-label={`Discovery Map quick tour, step ${stepIndex + 1} of ${TOUR_STEPS.length}`}
      >
        <div className={styles.mapTourHeader}>
          <span className={styles.mapTourBadge}>Quick tour</span>
          <button
            ref={closeRef}
            type="button"
            className={styles.mapTourClose}
            onClick={close}
            aria-label="Close tour"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        <div
          className={`${styles.mapTourIllustration} ${shouldReduceMotion ? styles.mapTourIllustrationStill : ''}`}
          aria-hidden
        >
          {step.id === 'search' && (
            <div className={styles.mapTourSearchDemo}>
              <span>What causes concern you?</span>
              <span className={styles.mapTourCaret} />
            </div>
          )}
          {step.id === 'markers' && (
            <div className={styles.mapTourMarkerDemo}>
              <span className={styles.mapTourMarkerRipple} />
              <span className={styles.mapTourMarkerDot} />
              <div className={styles.mapTourMarkerCard}>
                <div className={styles.mapTourMarkerCardTitle}>All Peoples Community Center</div>
                <div className={styles.mapTourMarkerCardMeta}>
                  Los Angeles, CA &middot; Not yet verified
                </div>
              </div>
            </div>
          )}
          {step.id === 'filters' && (
            <div className={styles.mapTourFiltersDemo}>
              <span className={styles.mapTourChip} style={{ width: '70%', animationDelay: '0s' }} />
              <span
                className={styles.mapTourChip}
                style={{ width: '55%', animationDelay: '0.7s' }}
              />
              <span
                className={styles.mapTourChip}
                style={{ width: '62%', animationDelay: '1.4s' }}
              />
            </div>
          )}
          {step.id === 'modes' && (
            <div className={styles.mapTourModesDemo}>
              <span className={styles.mapTourModePill} style={{ animationDelay: '0s' }}>
                DISCOVER
              </span>
              <span className={styles.mapTourModePill} style={{ animationDelay: '0.9s' }}>
                EVENTS
              </span>
            </div>
          )}
        </div>

        <h3 className={styles.mapTourTitle}>{step.title}</h3>
        <p className={styles.mapTourBody}>{step.body}</p>

        {step.id === 'search' && (
          <div className={styles.mapTourPromptGrid}>
            {DISCOVERY_TOUR_PROMPTS.map((prompt) => (
              <button
                key={prompt.query}
                type="button"
                className={`${styles.mapTourPromptChip} ${
                  triedPrompt === prompt.query ? styles.mapTourPromptChipActive : ''
                }`}
                onClick={() => tryPrompt(prompt.query)}
              >
                {prompt.query}
              </button>
            ))}
            {triedPrompt ? (
              <p className={styles.mapTourTried}>
                The map just filtered to organizations matching &ldquo;{triedPrompt}&rdquo;.{' '}
                <button
                  type="button"
                  className={styles.mapTourTriedClear}
                  onClick={clearTriedPrompt}
                >
                  Clear it
                </button>
              </p>
            ) : null}
          </div>
        )}

        <div className={styles.mapTourDots}>
          {TOUR_STEPS.map((s, i) => (
            <span
              key={s.id}
              className={`${styles.mapTourDot} ${i === stepIndex ? styles.mapTourDotActive : ''}`}
            />
          ))}
        </div>

        <div className={styles.mapTourActions}>
          <button type="button" className={styles.mapTourSkip} onClick={close}>
            Skip
          </button>
          <div className={styles.mapTourNav}>
            {stepIndex > 0 && (
              <button type="button" className={styles.mapTourBack} onClick={goBack}>
                Back
              </button>
            )}
            <button type="button" className={styles.mapTourNext} onClick={goNext}>
              {isLast ? 'Start exploring' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
