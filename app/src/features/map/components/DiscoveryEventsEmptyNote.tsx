import styles from '../DiscoveryMap.module.css';

interface DiscoveryEventsEmptyNoteProps {
  /** Current discovery mode. The note only shows while this is 'events'. */
  mode: string;
  /** Number of events currently on the map (the events-filtered feed length). */
  eventCount: number;
}

/**
 * Small floating note for Events mode with nothing scheduled.
 *
 * When the user flips the bottom toggle to Events and the events feed is empty,
 * this surfaces a tiny glass popup just above the mode toggle so the map does
 * not read as broken (Events mode hides HQ pins and campaigns, so an empty
 * events feed would otherwise leave a bare globe with no explanation).
 *
 * It reuses the shared `discoveryGlassPanel` chrome and the gold-accent inner
 * treatment that matches `.emptyEventsAlert`, and stays small and
 * non-interactive so it never covers the globe or the toggle.
 */
export function DiscoveryEventsEmptyNote({ mode, eventCount }: DiscoveryEventsEmptyNoteProps) {
  if (mode !== 'events' || eventCount > 0) return null;

  return (
    <div
      className={`${styles.eventsEmptyNote} discoveryGlassPanel`}
      role="status"
      aria-live="polite"
    >
      <p>
        <strong>No events currently listed.</strong> Come back for an event near you soon!
      </p>
    </div>
  );
}
