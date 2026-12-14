import { ExternalLink, MapPin, X } from 'lucide-react';
import { safeExternalHref } from '@lib/url/safeExternalHref';
import styles from '../DiscoveryMap.module.css';
import {
  resolveGiveAction,
  type CrisisAnswerState,
  type CrisisResponder,
} from '../utils/crisisDiscovery';

/**
 * The answer bubble. Sits under the floating search pill on the standalone map and says,
 * in order: what happened, who is responding, and how to help.
 *
 * WHY EVERY CARD CARRIES ITS REASON. "These organizations are helping" is a factual claim
 * about real charities during a disaster, which is exactly when a confident wrong answer
 * does the most damage. So a card never just appears: it says whether it is here because
 * the organization has a published site in the affected region, or because its mission
 * matches the kind of help this event calls for. Those are different strengths of claim
 * and the donor gets to see which one they are reading.
 *
 * The event headline carries its sources for the same reason. An unsourced headline is
 * dropped upstream in `parseCrisisEvent` rather than rendered without attribution.
 */

type Props = {
  state: CrisisAnswerState;
  onDismiss: () => void;
  onSelectResponder: (id: string) => void;
};

function locationLine(responder: CrisisResponder): string {
  if (responder.matchReason === 'response_site' && responder.responseSiteLabel) {
    return responder.responseSiteLabel;
  }
  return [responder.city, responder.state, responder.country].filter(Boolean).join(', ');
}

function ResponderCard({
  responder,
  onSelect,
}: {
  responder: CrisisResponder;
  onSelect: (id: string) => void;
}) {
  const give = resolveGiveAction(responder);
  const place = locationLine(responder);
  // parseCrisisResponders already guards this; checked again where it becomes a link.
  const donationHref = safeExternalHref(responder.donationUrl);

  return (
    <li className={styles.crisisCard}>
      <button
        type="button"
        className={styles.crisisCardMain}
        onClick={() => onSelect(responder.id)}
      >
        <span className={styles.crisisCardName}>{responder.name}</span>
        {place ? <span className={styles.crisisCardPlace}>{place}</span> : null}
        <span
          className={
            responder.matchReason === 'response_site'
              ? styles.crisisReasonOnSite
              : styles.crisisReasonMission
          }
        >
          {responder.matchReason === 'response_site' ? (
            <>
              <MapPin size={11} aria-hidden="true" /> Working in the affected area
            </>
          ) : (
            'Does this kind of relief work'
          )}
        </span>
      </button>

      {give === 'live' ? (
        <button type="button" className={styles.crisisGive} onClick={() => onSelect(responder.id)}>
          Give
        </button>
      ) : null}

      {give === 'extern' && donationHref ? (
        // Their own donate page. Labelled for what it is, because "Gives in seconds" is
        // reserved for organizations actually on our rail.
        <a
          className={styles.crisisGiveExtern}
          href={donationHref}
          target="_blank"
          rel="noopener noreferrer"
        >
          Give on their site <ExternalLink size={11} aria-hidden="true" />
        </a>
      ) : null}
    </li>
  );
}

export function DiscoveryCrisisAnswer({ state, onDismiss, onSelectResponder }: Props) {
  if (state.status === 'idle' || state.status === 'none') return null;

  if (state.status === 'loading') {
    return (
      <div className={`${styles.crisisPanel} discoveryGlassPanel`} role="status" aria-live="polite">
        <span className={styles.crisisLoading}>Checking what is happening there</span>
      </div>
    );
  }

  const event = state.event;
  if (!event) return null;

  return (
    <section
      className={`${styles.crisisPanel} discoveryGlassPanel`}
      aria-label="What is happening and who is responding"
    >
      <header className={styles.crisisHead}>
        <div className={styles.crisisHeadText}>
          <h2 className={styles.crisisHeadline}>{event.headline}</h2>
          <p className={styles.crisisSources}>
            {event.sources.slice(0, 3).map((source, index) => (
              <span key={source.url}>
                {index > 0 ? <span aria-hidden="true"> · </span> : null}
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.publisher || source.title}
                </a>
              </span>
            ))}
          </p>
        </div>
        <button
          type="button"
          className={styles.crisisClose}
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          <X size={14} aria-hidden="true" />
        </button>
      </header>

      {state.responders.length === 0 ? (
        // An honest coverage gap, said plainly. An empty list under a headline reads as a
        // broken feature; this reads as what it is.
        <p className={styles.crisisEmpty}>
          No organizations on Mind Light are working here yet. We are onboarding responders for this
          region.
        </p>
      ) : (
        <ul className={styles.crisisList}>
          {state.responders.map((responder) => (
            <ResponderCard key={responder.id} responder={responder} onSelect={onSelectResponder} />
          ))}
        </ul>
      )}
    </section>
  );
}
