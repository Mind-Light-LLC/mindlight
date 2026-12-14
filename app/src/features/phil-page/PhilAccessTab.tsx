import { useState } from 'react';
import { HeartHandshake, MapPinned, Users, type LucideIcon } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { CardHead } from './PhilPageCards';
import { ReachGroupCards } from './PhilReachCards';
import { buildFieldPrograms, buildStaffSeats } from './philPageAccessModel';
import type { ReachGroup } from './philPageModel';
import { usePhilFieldLines } from './usePhilFieldLines';
import styles from './philPage.module.css';

const PANELS: Readonly<Record<string, { title: string; aside: string; icon: LucideIcon }>> = {
  staff: { title: 'Staff and board', aside: 'Active seats in this workspace', icon: Users },
  field: { title: 'Field crew and volunteers', aside: 'Field lines by program', icon: MapPinned },
  supporters: { title: 'Donors and supporters', aside: 'Not connected', icon: HeartHandshake },
};

function StaffPanel({ team, doors }: { team: unknown; doors: readonly string[] }) {
  const seats = buildStaffSeats(team, doors);
  if (seats === null) return <p className={styles.note}>The team roster has not loaded yet.</p>;
  if (seats.length === 0) return <p className={styles.note}>No active seats in this workspace.</p>;
  return (
    <div className={styles.logWrap} role="table" aria-label="Staff and board who can reach Phil">
      <div className={`${styles.log} ${styles.logHead} ${styles.seat}`} role="row">
        <span role="columnheader">Name</span>
        <span role="columnheader">Role</span>
        <span role="columnheader">Doors</span>
        <span role="columnheader">Status</span>
      </div>
      {seats.map((seat) => (
        <div key={seat.id} className={`${styles.log} ${styles.seat}`} role="row">
          <span role="cell">
            <b>{seat.name}</b>
          </span>
          <span role="cell">{seat.role}</span>
          <span role="cell" className={styles.tnum}>
            {seat.doors}
          </span>
          <span role="cell">
            <span className={styles.chip} data-tone="done">
              {seat.status}
            </span>
          </span>
        </div>
      ))}
    </div>
  );
}

function FieldPanel({ nonprofitId, team }: { nonprofitId: string; team: unknown }) {
  const lines = usePhilFieldLines(nonprofitId, true);
  if (lines.isLoading) {
    return <SurfaceState state="loading" shape="rows" lines={3} label="Loading field lines" />;
  }
  if (lines.isError || !lines.data) {
    return (
      <SurfaceState
        state="error"
        surface="light"
        message="Field lines did not load."
        retry={() => void lines.refetch()}
      />
    );
  }
  const rows = buildFieldPrograms(lines.data.programs, lines.data.phonesByProgram, team);
  if (rows.length === 0) {
    return (
      <p className={styles.note}>
        Not set up. No programs yet, so no crew can text Phil. A program adds its crew&apos;s phones
        from its own page.
      </p>
    );
  }
  return (
    <>
      <div className={styles.logWrap} role="table" aria-label="Field lines by program">
        <div className={`${styles.log} ${styles.logHead} ${styles.program}`} role="row">
          <span role="columnheader">Program</span>
          <span role="columnheader">Lead who confirms</span>
          <span role="columnheader">Crew phones</span>
          <span role="columnheader">Field line</span>
        </div>
        {rows.map((row) => (
          <div key={row.id} className={`${styles.log} ${styles.program}`} role="row">
            <span role="cell">
              <b>{row.name}</b>
            </span>
            <span role="cell">{row.lead}</span>
            <span role="cell" className={styles.tnum}>
              {row.phones}
            </span>
            <span role="cell">
              <span className={styles.chip} data-tone={row.tone === 'on' ? 'done' : 'off'}>
                {row.line}
              </span>
            </span>
          </div>
        ))}
      </div>
      <p className={styles.note}>
        What a crew member texts is logged to their program. A lead confirms it before it counts.
      </p>
    </>
  );
}

/**
 * Access: the three groups who can reach Phil as cards; the chosen one opens a
 * panel below with its people (staff), its programs' field lines (field crew),
 * or why it is not connected (supporters). Inviting needs a backend, so there is
 * no invite form here yet.
 */
export function PhilAccessTab({
  groups,
  team,
  nonprofitId,
}: {
  groups: readonly ReachGroup[];
  team: unknown;
  nonprofitId: string;
}) {
  const [selected, setSelected] = useState('staff');
  const panel = PANELS[selected] ?? PANELS.staff;
  const staffDoors = groups.find((group) => group.id === 'staff')?.doors ?? [];
  if (!panel) return null;
  return (
    <>
      <ReachGroupCards groups={groups} selected={selected} onSelect={setSelected} />
      <section
        id="phil-access-group"
        className={styles.card}
        aria-labelledby="phil-page-access-group"
        data-testid="phil-access-panel"
      >
        <CardHead
          id="phil-page-access-group"
          icon={panel.icon}
          title={panel.title}
          aside={panel.aside}
        />
        {selected === 'field' ? (
          <FieldPanel nonprofitId={nonprofitId} team={team} />
        ) : selected === 'supporters' ? (
          <p className={styles.note}>
            Not connected. No door reaches Phil for donors or supporters yet, so nobody outside your
            team can text him.
          </p>
        ) : (
          <StaffPanel team={team} doors={staffDoors} />
        )}
      </section>
    </>
  );
}
