import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams } from 'react-router';
import { Building2, Maximize, Minimize, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { eventsApi } from '@/api';
import styles from './eventStage.module.css';
import { StagePledgeFeed, type StagePledge } from './StagePledgeFeed';

interface EventDetails {
  id: string;
  title: string;
  event_date: string;
  location?: string | null;
  nonprofits?: {
    id: string;
    name: string;
    logo_url?: string | null;
  } | null;
}

function EventStageScreen() {
  const { id: eventId } = useParams<{ id: string }>();
  const [event, setEvent] = useState<EventDetails | null>(null);
  const [, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [pledges, setPledges] = useState<StagePledge[]>([]);

  const totalRaised = useMemo(
    () =>
      pledges.reduce(
        (acc, pledge) => acc + (Number.isFinite(pledge.amount) ? pledge.amount : 0),
        0,
      ),
    [pledges],
  );
  const highestPledge = useMemo(
    () =>
      pledges.reduce(
        (max, pledge) => Math.max(max, Number.isFinite(pledge.amount) ? pledge.amount : 0),
        0,
      ),
    [pledges],
  );

  // Load event details
  useEffect(() => {
    if (!eventId) {
      return () => {};
    }
    let active = true;
    eventsApi
      .getWithNonprofit(eventId)
      .then((res) => {
        if (active && res.data) {
          setEvent(res.data as EventDetails);
        }
      })
      .catch(() => {
        // Fallback to offline event header
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [eventId]);

  // Synchronize incoming pledges from local storage and custom broadcast events
  useEffect(() => {
    const handleBroadcast = (e: Event) => {
      const customEvent = e as CustomEvent<StagePledge>;
      if (customEvent.detail) {
        setPledges((prev) => [customEvent.detail, ...prev]);
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === `mindlight_stage_pledge_${eventId}` && e.newValue) {
        try {
          const newPledge = JSON.parse(e.newValue) as StagePledge;
          setPledges((prev) => [newPledge, ...prev]);
        } catch {
          // Ignore invalid JSON
        }
      }
    };

    window.addEventListener('mindlight:stage_pledge', handleBroadcast);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('mindlight:stage_pledge', handleBroadcast);
      window.removeEventListener('storage', handleStorage);
    };
  }, [eventId]);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  return (
    <main className={styles.stageContainer}>
      <header className={styles.topBar}>
        <div className={styles.orgBadge}>
          {event?.nonprofits?.logo_url ? (
            <img
              src={event.nonprofits.logo_url}
              alt={event.nonprofits.name}
              className={styles.orgLogo}
            />
          ) : (
            <div className={styles.fallbackAvatar}>
              <Building2 size={20} />
            </div>
          )}
          <div>
            <div className={styles.orgName}>
              {event?.nonprofits?.name || 'Organization name not loaded'}
            </div>
            <h1 className={styles.galaTitle}>{event?.title || 'Event title not loaded'}</h1>
          </div>
        </div>

        <div className={styles.actionGroup}>
          <div className={styles.livePulse}>
            <span className={styles.pulseDot} />
            <span>EVENT STAGE</span>
          </div>

          <button
            type="button"
            className={styles.controlBtn}
            onClick={() => setSoundEnabled((v) => !v)}
            aria-label={soundEnabled ? 'Mute chimes' : 'Enable chimes'}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>

          <button
            type="button"
            className={styles.controlBtn}
            onClick={toggleFullscreen}
            aria-label="Toggle Projector Fullscreen"
          >
            {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
            <span>{isFullscreen ? 'Exit Fullscreen' : 'Projector Mode'}</span>
          </button>
        </div>
      </header>

      <section className={styles.mainStageGrid}>
        <article className={styles.heroCard}>
          <div>
            <div className={styles.cardHeader}>
              <span className={styles.cardTitle}>Pledges on this stage</span>
              <span className={styles.goalBadge}>
                <Sparkles size={18} /> No goal saved
              </span>
            </div>

            <div className={styles.raisedTotal}>
              {pledges.length === 0 ? 'None yet' : `$${totalRaised.toLocaleString()}`}
            </div>
            <div className={styles.goalTarget}>No fundraising goal is saved for this event.</div>
          </div>

          <div className={styles.statRow}>
            <div className={styles.statCard}>
              <div className={styles.statCardLabel}>Total Pledges</div>
              <div className={styles.statCardValue}>{pledges.length}</div>
            </div>
            <div className={styles.statCard}>
              <div className={styles.statCardLabel}>Highest Paddle Raise</div>
              <div className={styles.statCardHighlight}>
                {pledges.length === 0 ? 'None recorded' : `$${highestPledge.toLocaleString()}`}
              </div>
            </div>
          </div>
        </article>

        <StagePledgeFeed pledges={pledges} eventId={eventId} />
      </section>
    </main>
  );
}

export default EventStageScreen;
