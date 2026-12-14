import type { ProgramSurfaceRecord } from '@api';
import { InventoryList, type InventorySenderBadge } from '@features/program-surfaces';
import type { ProgramsPageData } from '../../data/programsPageData';
import { workbenchStyles } from '../../workbench/programWorkbenchStyles';
import type { PersonPill, ScaleSheetTotals } from './programOperatingRoomModel';

const sectionCard = {
  ...workbenchStyles.rowCard,
  padding: '0.9rem 1rem',
  gap: '0.65rem',
} as const;

const splitGrid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
  gap: '0.75rem',
} as const;

const metricRow = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '0.45rem 0',
  borderBottom: '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.08))',
  fontSize: '0.86rem',
} as const;

export function PersonPillsRow({ people }: { readonly people: readonly PersonPill[] }) {
  if (people.length === 0) {
    return (
      <span style={workbenchStyles.label}>
        No staff or volunteers assigned yet. Use Open roster to add crew.
      </span>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
      {people.map((person) => (
        <span
          key={person.id}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.2rem 0.55rem',
            borderRadius: '999px',
            background:
              person.role === 'Staff' ? 'rgba(13, 148, 136, 0.1)' : 'rgba(180, 83, 9, 0.08)',
            border: '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.1))',
            fontSize: '0.78rem',
            fontWeight: 600,
          }}
        >
          <span>{person.initials}</span>
          <span>{person.name}</span>
          <span style={{ opacity: 0.7 }}>{person.role}</span>
        </span>
      ))}
    </div>
  );
}

export function SharedPantrySection({
  records,
  loading,
  error,
  resolveSender,
  onAdjust,
  onRemove,
  onConfirmCount,
  title = 'Pantry',
  caption = 'Photos texted to Phil · newest first',
}: {
  readonly records: ProgramSurfaceRecord[];
  readonly loading: boolean;
  readonly error?: string | null;
  readonly resolveSender: (phone: string) => InventorySenderBadge | null;
  readonly onAdjust: (r: ProgramSurfaceRecord, nextQty: number) => void;
  readonly onRemove: (r: ProgramSurfaceRecord) => void;
  readonly onConfirmCount: (r: ProgramSurfaceRecord) => void;
  readonly title?: string;
  readonly caption?: string;
}) {
  return (
    <section style={sectionCard} aria-label={title}>
      <div style={workbenchStyles.rowTop}>
        <strong>{title}</strong>
        <span style={workbenchStyles.label}>{caption}</span>
      </div>
      {error ? (
        <p role="alert" style={workbenchStyles.label}>
          {error}
        </p>
      ) : loading ? (
        <p style={workbenchStyles.label}>Loading shared pantry records...</p>
      ) : records.length === 0 ? (
        <p style={workbenchStyles.label}>
          No pantry photos logged yet. Text a photo of produce, pallets, or shelves to Phil and it
          appears here with the sender and time.
        </p>
      ) : (
        <InventoryList
          records={records}
          resolveSender={resolveSender}
          onAdjust={onAdjust}
          onRemove={onRemove}
          onConfirmCount={onConfirmCount}
        />
      )}
    </section>
  );
}

export function DistributionLowerGrid({
  enrolledCount,
  people,
  lowStock,
}: {
  readonly enrolledCount: number;
  readonly people: readonly PersonPill[];
  readonly lowStock: ReadonlyArray<{ name: string; quantity: number; unit: string }>;
}) {
  return (
    <div style={splitGrid}>
      <section style={sectionCard} aria-label="This service">
        <div style={workbenchStyles.rowTop}>
          <strong>This service</strong>
          <span style={workbenchStyles.label}>Shift summary</span>
        </div>
        <div style={metricRow}>
          <span>Households enrolled</span>
          <strong>{enrolledCount}</strong>
        </div>
        <div style={metricRow}>
          <span>Link2Feed status</span>
          <span style={workbenchStyles.label}>Client system stays separate</span>
        </div>
        <p style={workbenchStyles.label}>
          Link2Feed stays the client list. This card is the shift.
        </p>
      </section>

      <section style={sectionCard} aria-label="On this shift">
        <div style={workbenchStyles.rowTop}>
          <strong>On this shift</strong>
          <span style={workbenchStyles.label}>Too low for tomorrow</span>
        </div>
        <PersonPillsRow people={people} />
        {lowStock.length > 0 ? (
          lowStock.map((item) => (
            <div key={item.name} style={metricRow}>
              <span>{item.name}</span>
              <strong>
                {item.quantity} {item.unit}
              </strong>
            </div>
          ))
        ) : (
          <p style={workbenchStyles.label}>No low-stock alerts flagged from logged counts yet.</p>
        )}
      </section>
    </div>
  );
}

export function RecoveryRoomSections({
  stops,
  scale,
  wasteRecords,
  resolveSender,
  onAdjust,
  onRemove,
}: {
  readonly stops: readonly ProgramSurfaceRecord[];
  readonly scale: ScaleSheetTotals;
  readonly wasteRecords: ProgramSurfaceRecord[];
  readonly resolveSender: (phone: string) => InventorySenderBadge | null;
  readonly onAdjust: (r: ProgramSurfaceRecord, nextQty: number) => void;
  readonly onRemove: (r: ProgramSurfaceRecord) => void;
}) {
  const categories = [
    { label: 'Produce lb', value: scale.produceLb },
    { label: 'Dairy lb', value: scale.dairyLb },
    { label: 'Protein lb', value: scale.proteinLb },
    { label: 'Grains lb', value: scale.grainsLb },
    { label: 'Prepared', value: scale.preparedLb },
    { label: 'Non-food', value: scale.nonFoodLb },
    { label: 'Other lb', value: scale.otherLb },
  ];
  return (
    <>
      <section style={sectionCard} aria-label="Stops">
        <div style={workbenchStyles.rowTop}>
          <strong>Stops</strong>
          <span style={workbenchStyles.label}>
            MealConnect stays the donor network. This is the door.
          </span>
        </div>
        {stops.length === 0 ? (
          <p style={workbenchStyles.label}>
            No recovery stops logged today yet. Text a scale sheet or pickup photo to Phil to log a
            stop.
          </p>
        ) : (
          stops.map((s) => (
            <div key={s.id} style={metricRow}>
              <span>{String(s.data.site_name ?? s.data.name ?? 'Recovery stop')}</span>
              <strong>{String(s.data.status ?? 'Logged')}</strong>
            </div>
          ))
        )}
      </section>

      <section style={sectionCard} aria-label="Scale sheet">
        <div style={workbenchStyles.rowTop}>
          <strong>Scale sheet</strong>
          <span style={workbenchStyles.label}>{scale.totalLb} lb total</span>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(92px, 1fr))',
            gap: '0.5rem',
          }}
        >
          {categories.map((cat) => (
            <div
              key={cat.label}
              style={{
                padding: '0.55rem 0.65rem',
                borderRadius: '10px',
                border: '1px solid var(--ml-color-border-subtle, rgba(26,26,23,0.1))',
              }}
            >
              <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>{cat.value}</div>
              <div style={workbenchStyles.label}>{cat.label}</div>
            </div>
          ))}
        </div>
      </section>

      <section style={sectionCard} aria-label="Spoilage">
        <div style={workbenchStyles.rowTop}>
          <strong>Spoilage</strong>
          <span style={workbenchStyles.label}>Same camera. This does not increase on-hand.</span>
        </div>
        {wasteRecords.length === 0 ? (
          <p style={workbenchStyles.label}>No spoiled loads logged today.</p>
        ) : (
          <InventoryList
            records={wasteRecords}
            resolveSender={resolveSender}
            onAdjust={onAdjust}
            onRemove={onRemove}
          />
        )}
      </section>
    </>
  );
}

export function MobilePantryRoomSections({
  runRecords,
  pantryRecords,
  people,
  resolveSender,
  onAdjust,
  onRemove,
  onConfirmCount,
}: {
  readonly runRecords: readonly ProgramSurfaceRecord[];
  readonly pantryRecords: ProgramSurfaceRecord[];
  readonly people: readonly PersonPill[];
  readonly resolveSender: (phone: string) => InventorySenderBadge | null;
  readonly onAdjust: (r: ProgramSurfaceRecord, nextQty: number) => void;
  readonly onRemove: (r: ProgramSurfaceRecord) => void;
  readonly onConfirmCount: (r: ProgramSurfaceRecord) => void;
}) {
  return (
    <div style={splitGrid}>
      <section style={sectionCard} aria-label="The run">
        <div style={workbenchStyles.rowTop}>
          <strong>The run</strong>
          <span style={workbenchStyles.label}>Texted from the truck</span>
        </div>
        {runRecords.length === 0 ? (
          <p style={workbenchStyles.label}>
            No site arrival texted yet. Text a photo with the lot name to Phil to log arrival and
            crew.
          </p>
        ) : (
          runRecords.map((r) => (
            <div key={r.id} style={metricRow}>
              <span>{String(r.data.site_name ?? r.data.name ?? 'Site check-in')}</span>
              <span style={workbenchStyles.label}>
                {new Date(r.created_at).toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))
        )}
      </section>

      <section style={sectionCard} aria-label="Truck and pantry">
        <div style={workbenchStyles.rowTop}>
          <strong>Truck and pantry</strong>
          <span style={workbenchStyles.label}>Shared stock &amp; crew</span>
        </div>
        <PersonPillsRow people={people} />
        {pantryRecords.length > 0 ? (
          <InventoryList
            records={pantryRecords.slice(0, 5)}
            resolveSender={resolveSender}
            onAdjust={onAdjust}
            onRemove={onRemove}
            onConfirmCount={onConfirmCount}
          />
        ) : (
          <p style={workbenchStyles.label}>No truck stock movements logged today.</p>
        )}
      </section>
    </div>
  );
}

export function EducationRoomSections({
  sessionRecords,
  data,
}: {
  readonly sessionRecords: readonly ProgramSurfaceRecord[];
  readonly data: ProgramsPageData;
}) {
  const sessionsCount = sessionRecords.length;
  const totalPeople = sessionRecords.reduce(
    (sum, r) => sum + (typeof r.data.headcount === 'number' ? r.data.headcount : 0),
    0,
  );
  const poundsDiverted = sessionRecords.reduce(
    (sum, r) => sum + (typeof r.data.pounds_diverted === 'number' ? r.data.pounds_diverted : 0),
    0,
  );
  const triagePending = data.fieldReports.count;
  return (
    <>
      <section style={sectionCard} aria-label="Session">
        <div style={workbenchStyles.rowTop}>
          <strong>Session</strong>
          <span style={workbenchStyles.label}>A class photo files here, never as stock</span>
        </div>
        {sessionRecords.length === 0 ? (
          <p style={workbenchStyles.label}>
            No class session logged yet. Text a room photo and headcount to Phil to log a session.
            {triagePending > 0 ? ` (${triagePending} field report waiting in triage.)` : ''}
          </p>
        ) : (
          sessionRecords.map((r) => (
            <div key={r.id} style={metricRow}>
              <span>{String(r.data.location ?? r.data.name ?? 'Class session')}</span>
              <strong>{Number(r.data.headcount ?? 0)} people</strong>
            </div>
          ))
        )}
        <p style={workbenchStyles.label}>
          A photo of food during a session still files on the shared pantry, under Distribution,
          Recovery, and Mobile Pantry.
        </p>
      </section>

      <div style={splitGrid}>
        <section style={sectionCard} aria-label="This month">
          <div style={workbenchStyles.rowTop}>
            <strong>This month</strong>
            <span style={workbenchStyles.label}>The number a funder asks for</span>
          </div>
          <div style={metricRow}>
            <span>Sessions</span>
            <strong>{sessionsCount}</strong>
          </div>
          <div style={metricRow}>
            <span>People</span>
            <strong>{totalPeople}</strong>
          </div>
          <div style={metricRow}>
            <span>Pounds diverted</span>
            <strong>{poundsDiverted} lb</strong>
          </div>
        </section>

        <section style={sectionCard} aria-label="Kit on hand">
          <div style={workbenchStyles.rowTop}>
            <strong>Kit on hand</strong>
            <span style={workbenchStyles.label}>Not pantry food</span>
          </div>
          <p style={workbenchStyles.label}>
            Track handouts, teaching scales, and sorting bins separately from shared pantry stock.
          </p>
        </section>
      </div>
    </>
  );
}
