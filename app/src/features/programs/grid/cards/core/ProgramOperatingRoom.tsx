import { ArrowLeft, RefreshCw } from 'lucide-react';
import { resolveProgramStaffing } from '../../../utils/programStaff';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { openProgramSidePortalDraft } from '../../workbench/programSidePortalBridge';
import { buildProgramOnePagerDraft } from '../../workbench/programWorkbenchDrafts';
import {
  pillButtonStyle,
  portalActionStyle,
  primaryActionStyle,
  workbenchStyles,
} from '../../workbench/programWorkbenchStyles';
import {
  DistributionLowerGrid,
  EducationRoomSections,
  MobilePantryRoomSections,
  RecoveryRoomSections,
  SharedPantrySection,
} from './ProgramOperatingRoomSections';
import { MealConnectPickupsSection } from './MealConnectPickupsSection';
import {
  buildSenderResolver,
  buildShiftPeople,
  computeSharedPantryStats,
  getRoomHeadline,
  inferProgramRoomKind,
  readScaleSheetTotals,
} from './programOperatingRoomModel';
import { useProgramOperatingRoomData } from './useProgramOperatingRoomData';

export interface ProgramOperatingRoomProps {
  readonly data: ProgramsPageData;
  readonly program: ProgramsPageProgram;
  readonly programs: readonly ProgramsPageProgram[];
  readonly onSelectProgram: (programId: string) => void;
  readonly onBackToDirectory: () => void;
  readonly onOpenRoster: (programId: string) => void;
  readonly onClosePopup?: () => void;
}

export function ProgramOperatingRoom({
  data,
  program,
  programs,
  onSelectProgram,
  onBackToDirectory,
  onOpenRoster,
  onClosePopup,
}: ProgramOperatingRoomProps) {
  const kind = inferProgramRoomKind(program.name);
  const leadName = resolveProgramStaffing(program, data.roster).lead?.name ?? null;
  const headline = getRoomHeadline(kind, program.name, leadName);

  const roomData = useProgramOperatingRoomData({
    nonprofitId: data.nonprofitId,
    programs,
    activeProgram: program,
  });
  const resolveSender = buildSenderResolver(roomData.channels, data.roster);
  const pantryStats = computeSharedPantryStats(roomData.pantryRecords);
  const people = buildShiftPeople(program, data, roomData.channels);
  const scale = readScaleSheetTotals(roomData.programRecords);

  const stops = roomData.programRecords.filter(
    (r) => r.module_type === 'field_sites' || r.data.kind === 'recovery_stop',
  );
  const runRecords = roomData.programRecords.filter(
    (r) => r.module_type === 'field_sites' || r.data.kind === 'site_arrival',
  );
  const sessionRecords = roomData.programRecords.filter(
    (r) => r.module_type === 'session_log' || r.data.kind === 'education_session',
  );
  const enrolledCount =
    data.activeEnrollment &&
    typeof data.activeEnrollment === 'object' &&
    'total' in data.activeEnrollment
      ? Number((data.activeEnrollment as { total?: number }).total ?? 0)
      : 0;

  return (
    <div style={workbenchStyles.root} data-testid={`program-operating-room-${kind}`}>
      <div style={workbenchStyles.rowTop}>
        <div style={workbenchStyles.actionRow}>
          <button
            type="button"
            style={portalActionStyle()}
            data-testid="room-back-to-directory"
            onClick={onBackToDirectory}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to directory</span>
          </button>
          <div style={workbenchStyles.pillGroup} role="tablist" aria-label="Switch program room">
            {programs.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={p.id === program.id}
                style={pillButtonStyle(p.id === program.id)}
                onClick={() => onSelectProgram(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          style={portalActionStyle()}
          aria-label="Refresh program room"
          onClick={() => void roomData.reload()}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      <div style={workbenchStyles.headerCard}>
        <div>
          <p style={workbenchStyles.eyebrow}>{headline.eyebrow}</p>
          <h3 style={workbenchStyles.heading}>{headline.title}</h3>
          <p style={workbenchStyles.subcopy}>{headline.subtitle}</p>
        </div>
        <div style={workbenchStyles.actionRow}>
          <span style={workbenchStyles.badge}>{program.status ?? 'Active'}</span>
          <button
            type="button"
            style={portalActionStyle()}
            onClick={() => onOpenRoster(program.id)}
          >
            Open roster
          </button>
        </div>
      </div>

      {roomData.error ? (
        <div role="alert" style={workbenchStyles.receiptBanner}>
          {roomData.error}
        </div>
      ) : null}

      <div
        style={{
          ...workbenchStyles.rowCard,
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: '0.85rem',
          alignItems: 'center',
        }}
      >
        {kind === 'distribution' ? (
          <>
            <span>
              <strong>{enrolledCount}</strong> enrolled
            </span>
            <span>·</span>
            <span>
              <strong>{pantryStats.totalOnHand}</strong> units on hand
            </span>
            <span>·</span>
            <span>
              <strong>{pantryStats.lowStock.length}</strong> items low for tomorrow
            </span>
          </>
        ) : kind === 'recovery' ? (
          <>
            <span>
              <strong>{scale.totalLb} lb</strong> recovered
            </span>
            <span>·</span>
            <span>
              <strong>{stops.length}</strong> stops logged
            </span>
            <span>·</span>
            <span>
              <strong>{pantryStats.totalWaste}</strong> wasted, not in pantry
            </span>
          </>
        ) : kind === 'mobile' ? (
          <>
            <span>
              <strong>{runRecords.length}</strong> site check-ins
            </span>
            <span>·</span>
            <span>
              <strong>{enrolledCount}</strong> households
            </span>
            <span>·</span>
            <span>
              <strong>{pantryStats.totalOnHand}</strong> units on shared pantry
            </span>
          </>
        ) : (
          <>
            <span>
              <strong>{sessionRecords.length}</strong> sessions
            </span>
            <span>·</span>
            <span>
              <strong>{enrolledCount}</strong> participants
            </span>
            <span>·</span>
            <span>No pantry stock held here</span>
          </>
        )}
      </div>

      {kind === 'distribution' ? (
        <>
          <SharedPantrySection
            records={pantryStats.items.map((x) => x.record)}
            loading={roomData.loading}
            error={roomData.error}
            resolveSender={resolveSender}
            onAdjust={(r, qty) => void roomData.adjustQuantity(r, qty)}
            onRemove={(r) => void roomData.removeRecord(r)}
            onConfirmCount={(r) => void roomData.confirmCount(r)}
          />
          <DistributionLowerGrid
            enrolledCount={enrolledCount}
            people={people}
            lowStock={pantryStats.lowStock}
          />
        </>
      ) : null}

      {kind === 'recovery' ? (
        <>
          <MealConnectPickupsSection
            pickups={roomData.mealConnectPickups}
            programRecords={roomData.programRecords}
            donorSitesCount={roomData.mealConnectDonorSitesCount}
            loading={roomData.loading}
            error={roomData.mealConnectError}
            processingPickupId={roomData.processingPickupId}
            onProcessPickup={(input) => roomData.processPickup(input)}
          />
          <RecoveryRoomSections
            stops={stops}
            scale={scale}
            wasteRecords={pantryStats.wasteItems.map((x) => x.record)}
            resolveSender={resolveSender}
            onAdjust={(r, qty) => void roomData.adjustQuantity(r, qty)}
            onRemove={(r) => void roomData.removeRecord(r)}
          />
          <SharedPantrySection
            title="Shared pantry (inbound)"
            caption="Recovery pounds land here"
            records={pantryStats.items.map((x) => x.record)}
            loading={roomData.loading}
            error={roomData.error}
            resolveSender={resolveSender}
            onAdjust={(r, qty) => void roomData.adjustQuantity(r, qty)}
            onRemove={(r) => void roomData.removeRecord(r)}
            onConfirmCount={(r) => void roomData.confirmCount(r)}
          />
        </>
      ) : null}

      {kind === 'mobile' ? (
        <MobilePantryRoomSections
          runRecords={runRecords}
          pantryRecords={pantryStats.items.map((x) => x.record)}
          people={people}
          resolveSender={resolveSender}
          onAdjust={(r, qty) => void roomData.adjustQuantity(r, qty)}
          onRemove={(r) => void roomData.removeRecord(r)}
          onConfirmCount={(r) => void roomData.confirmCount(r)}
        />
      ) : null}

      {kind === 'education' ? (
        <EducationRoomSections sessionRecords={sessionRecords} data={data} />
      ) : null}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          style={primaryActionStyle()}
          onClick={() =>
            openProgramSidePortalDraft(buildProgramOnePagerDraft(program, data), onClosePopup)
          }
        >
          Ask Phil about {program.name}
        </button>
      </div>
    </div>
  );
}
