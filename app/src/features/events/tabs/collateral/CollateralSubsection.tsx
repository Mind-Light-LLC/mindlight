import { useState } from 'react';
import { Printer } from 'lucide-react';
import CustomSelect from '@components/ui/CustomSelect';
import { EmptyState } from '@components/ui/EmptyState';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import boardStyles from '../components/eventBoard.module.css';
import { CanvaComposioCard } from './CanvaComposioCard';
import { AuctionPaddlesCard } from './AuctionPaddlesCard';
import { TableTentsCard } from './TableTentsCard';
import { PlacardsCard } from './PlacardsCard';
import styles from './collateral.module.css';

interface EventLite {
  id: string;
  title: string;
  event_date?: string;
  location?: string | { name?: string } | null;
}

interface CollateralSubsectionProps {
  events?: EventLite[];
}

interface NonprofitLetterhead {
  name?: string | null;
  ein?: string | null;
}

function useLetterheadNonprofit(): NonprofitLetterhead | null {
  try {
    const data = useWorkspaceData();
    return (data?.nonprofit as NonprofitLetterhead | null) ?? null;
  } catch {
    return null;
  }
}

export function CollateralSubsection({ events = [] }: CollateralSubsectionProps) {
  const [selectedEventId, setSelectedEventId] = useState<string>(events[0]?.id || '');
  const nonprofit = useLetterheadNonprofit();

  if (events.length === 0) {
    return (
      <EmptyState
        icon={Printer}
        surface="light"
        title="No events yet"
        description="Create an event before printing a program, badges, or a post. Nothing is drafted until an event is on the record."
      />
    );
  }

  const selectedEvent = events.find((e) => e.id === selectedEventId) || events[0];

  const orgName = nonprofit?.name?.trim() || 'Your organization';
  const orgEin = nonprofit?.ein?.trim() ? `EIN ${nonprofit.ein.trim()}` : 'EIN not on this screen';
  const locationLabel =
    typeof selectedEvent.location === 'string'
      ? selectedEvent.location
      : selectedEvent.location?.name || '';
  const dateLabel = selectedEvent.event_date
    ? new Date(selectedEvent.event_date).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Upcoming event date';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      <header className={styles.studioHeader}>
        <div>
          <h2 className={styles.studioTitle}>Print and Collateral</h2>
          <p className={styles.studioSubtitle}>
            Print files for an event on the record. A layout appears here only after it is saved.
          </p>
        </div>

        {events.length > 0 && (
          <div className={styles.selectGroup}>
            <span style={{ fontWeight: 600 }}>Active Event:</span>
            <CustomSelect
              variant="inline"
              value={selectedEvent.id}
              onChange={(e) => setSelectedEventId(e.target.value)}
              aria-label="Event filter for collateral"
            >
              {events.map((evt) => (
                <option key={evt.id} value={evt.id}>
                  {evt.title}
                </option>
              ))}
            </CustomSelect>
          </div>
        )}
      </header>

      <div className={boardStyles.boardGrid}>
        <section aria-label="Collateral" className={boardStyles.boardCard}>
          <div className={boardStyles.boardHeader}>
            <span className={boardStyles.eyebrow}>
              PRINT AND COLLATERAL · {selectedEvent.title}
            </span>
            <span className={boardStyles.metaText}>Report standards set the letterhead</span>
          </div>

          <div className={boardStyles.stackList}>
            {[
              ['Program', 'No program is saved for this event.'],
              ['Name badges', 'No badge file is saved.'],
              ['Table cards', 'No table cards are saved.'],
              ['Social post', 'No social post is saved.'],
            ].map(([title, detail]) => (
              <div key={title} className={boardStyles.rowBox}>
                <div>
                  <div className={boardStyles.rowTitle}>{title}</div>
                  <div className={boardStyles.rowSub}>{detail}</div>
                </div>
                <span className={boardStyles.metaText}>Not saved</span>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Preview" className={boardStyles.boardCard}>
          <div className={boardStyles.boardHeader}>
            <span className={boardStyles.eyebrow}>EVENT RECORD</span>
            <span className={boardStyles.metaText}>No print file saved</span>
          </div>

          <div className={boardStyles.previewFrame}>
            <div className={boardStyles.previewTitle}>{selectedEvent.title}</div>
            <div className={boardStyles.rowSub}>
              {dateLabel}
              {locationLabel ? `, ${locationLabel}` : ''}
            </div>
            <div className={boardStyles.rowTitle}>
              No program or social post is saved. This preview is the event record only.
            </div>
            <div className={boardStyles.previewFooter}>
              {orgName} · {orgEin}
            </div>
          </div>
        </section>
      </div>

      <div className={styles.grid}>
        <CanvaComposioCard />
        <AuctionPaddlesCard eventTitle={selectedEvent.title} />
        <TableTentsCard />
        <PlacardsCard />
      </div>
    </div>
  );
}

export default CollateralSubsection;
