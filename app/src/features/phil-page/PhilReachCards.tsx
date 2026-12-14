import { ChevronRight, DoorOpen } from 'lucide-react';
import { CardHead } from './PhilPageCards';
import type { DoorTile, ReachGroup } from './philPageModel';
import { doorLastUsed, type ChannelUsage } from './philPageNow';
import styles from './philPage.module.css';

/**
 * Where Phil is active: every door, whether it is on, and when someone last used
 * it. Each status is a fact the product enforces; an unanswered read says so.
 */
export function DoorsCard({
  doors,
  usage,
  now,
}: {
  doors: readonly DoorTile[];
  usage: ChannelUsage;
  now: Date;
}) {
  return (
    <section className={styles.card} aria-labelledby="phil-page-doors" data-testid="phil-doors">
      <CardHead
        id="phil-page-doors"
        icon={DoorOpen}
        title="Where Phil is active"
        aside="Every door, and when someone last used it"
      />
      <ul className={styles.tiles}>
        {doors.map((door) => (
          <li key={door.id} className={styles.tile} data-door={door.id}>
            <b>{door.name}</b>
            <span className={styles.tileStatus} data-tone={door.tone}>
              <i aria-hidden="true" />
              {door.status}
            </span>
            <span className={styles.tileLast} data-testid={`phil-door-last-${door.id}`}>
              {doorLastUsed(door.id, usage, now)}
            </span>
            <small>{door.detail}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}

const GROUP_CTA: Readonly<Record<string, string>> = {
  staff: 'See people',
  field: 'See programs',
  supporters: 'See why',
};

/** Who can reach Phil, by principal kind. Choosing a group opens its panel below. */
export function ReachGroupCards({
  groups,
  selected,
  onSelect,
}: {
  groups: readonly ReachGroup[];
  selected: string;
  onSelect: (groupId: string) => void;
}) {
  return (
    <ul className={styles.groupCards} aria-label="Who can reach Phil" data-testid="phil-who">
      {groups.map((group) => (
        <li key={group.id} data-group={group.id}>
          <button
            type="button"
            className={styles.groupCard}
            aria-pressed={group.id === selected}
            aria-controls="phil-access-group"
            onClick={() => onSelect(group.id)}
          >
            <b>{group.name}</b>
            <span className={styles.whoCount}>{group.count}</span>
            {group.doors.length > 0 ? (
              <span className={styles.doorChips}>
                {group.doors.map((door) => (
                  <span key={door} className={styles.doorChip}>
                    {door}
                  </span>
                ))}
              </span>
            ) : null}
            <small>{group.detail}</small>
            <span className={styles.groupCta}>
              {GROUP_CTA[group.id] ?? 'See more'}
              <ChevronRight size={14} aria-hidden="true" />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
