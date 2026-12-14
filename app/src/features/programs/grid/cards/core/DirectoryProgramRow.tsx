import { v8Usd } from '@features/widgets';
import { resolveProgramStaffing } from '../../../utils/programStaff';
import type { ProgramsPageData, ProgramsPageProgram } from '../../data/programsPageData';
import { openProgramSidePortalDraft } from '../../workbench/programSidePortalBridge';
import { readProgramCapacity } from '../../workbench/programWorkbenchData';
import { buildProgramOnePagerDraft } from '../../workbench/programWorkbenchDrafts';
import {
  pillButtonStyle,
  portalActionStyle,
  primaryActionStyle,
  workbenchStyles,
} from '../../workbench/programWorkbenchStyles';
import { DIRECTORY_STATUS_OPTIONS, type ProgramStatusOption } from './QuickCreateProgramBar';

function normalizeProgramStatus(raw: unknown): ProgramStatusOption {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : 'active';
  if (s === 'planning' || s === 'paused') return s;
  return 'active';
}

export interface DirectoryProgramRowProps {
  readonly program: ProgramsPageProgram;
  readonly data: ProgramsPageData;
  readonly canManage: boolean;
  readonly busyKey: string | null;
  readonly targetInput: string | undefined;
  readonly onTargetInputChange: (programId: string, value: string) => void;
  readonly onToggleStatus: (program: ProgramsPageProgram, status: ProgramStatusOption) => void;
  readonly onSaveCapacity: (program: ProgramsPageProgram) => void;
  readonly onOpenRoom: (programId: string) => void;
  readonly open: (key: string) => void;
  readonly close?: () => void;
}

export function DirectoryProgramRow({
  program,
  data,
  canManage,
  busyKey,
  targetInput,
  onTargetInputChange,
  onToggleStatus,
  onSaveCapacity,
  onOpenRoom,
  open,
  close,
}: DirectoryProgramRowProps) {
  const doors = data.bodies?.doors;
  const currentStatus = normalizeProgramStatus(program.status);
  const lead = resolveProgramStaffing(program, data.roster).lead?.name ?? null;
  const fin = data.financials[program.id];
  const existingCap = readProgramCapacity(program);
  const inputVal =
    targetInput !== undefined ? targetInput : existingCap !== null ? String(existingCap) : '';

  return (
    <div style={workbenchStyles.rowCard}>
      <div style={workbenchStyles.rowTop}>
        <div>
          <button
            type="button"
            onClick={() => onOpenRoom(program.id)}
            style={{
              border: 'none',
              background: 'transparent',
              padding: 0,
              font: 'inherit',
              fontWeight: 700,
              color: 'inherit',
              cursor: 'pointer',
              textDecoration: 'underline',
              textUnderlineOffset: '3px',
            }}
          >
            {program.name}
          </button>
          <span style={{ ...workbenchStyles.label, marginLeft: '0.55rem' }}>
            {lead ? `Lead: ${lead}` : 'Lead unassigned'}
            {data.mappedProgramIds.has(program.id) ? ' · On map' : ''}
            {typeof fin?.budget === 'number' && fin.budget > 0
              ? ` · Budget ${v8Usd(fin.budget)}`
              : ''}
          </span>
        </div>
        <div
          role="group"
          aria-label={`Status for ${program.name}`}
          style={workbenchStyles.pillGroup}
        >
          {DIRECTORY_STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={!canManage || busyKey === `status-${program.id}`}
              aria-pressed={currentStatus === opt.value}
              style={pillButtonStyle(currentStatus === opt.value)}
              onClick={() => onToggleStatus(program, opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div style={workbenchStyles.rowTop}>
        <div style={workbenchStyles.actionRow}>
          <input
            type="number"
            min={1}
            aria-label={`Capacity target for ${program.name}`}
            value={inputVal}
            onChange={(e) => onTargetInputChange(program.id, e.target.value)}
            placeholder="Target seats"
            style={{ ...workbenchStyles.input, width: '130px', height: '34px' }}
          />
          <button
            type="button"
            disabled={!canManage || busyKey === `cap-${program.id}`}
            style={portalActionStyle()}
            onClick={() => onSaveCapacity(program)}
          >
            Save Target
          </button>
        </div>

        <div style={workbenchStyles.actionRow}>
          <button
            type="button"
            style={primaryActionStyle()}
            data-testid={`open-room-${program.id}`}
            onClick={() => onOpenRoom(program.id)}
          >
            Open room
          </button>
          <button
            type="button"
            style={portalActionStyle()}
            onClick={() => {
              data.bodies?.bene?.setSelectedProgramId?.(program.id);
              open('enrolled');
            }}
          >
            Open roster
          </button>
          {doors ? (
            <button type="button" style={portalActionStyle()} onClick={() => doors.onEdit(program)}>
              Edit blueprint
            </button>
          ) : null}
          <button
            type="button"
            style={primaryActionStyle()}
            onClick={() =>
              openProgramSidePortalDraft(buildProgramOnePagerDraft(program, data), close)
            }
          >
            Draft Program One-Pager in Side Portal
          </button>
        </div>
      </div>
    </div>
  );
}
