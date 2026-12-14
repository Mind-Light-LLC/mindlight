/**
 * Inline quick program creation bar for `DirectoryStatusWorkbench`.
 */
import { useState, type FormEvent } from 'react';
import {
  pillButtonStyle,
  primaryActionStyle,
  workbenchStyles,
} from '../../workbench/programWorkbenchStyles';

export const DIRECTORY_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'planning', label: 'Planning' },
  { value: 'paused', label: 'Paused' },
] as const;

export type ProgramStatusOption = (typeof DIRECTORY_STATUS_OPTIONS)[number]['value'];

export interface QuickCreateProgramInput {
  name: string;
  status: ProgramStatusOption;
  capacity: number | null;
}

export interface QuickCreateProgramBarProps {
  busy: boolean;
  atProgramLimit: boolean;
  onCreateProgram: (input: QuickCreateProgramInput) => Promise<void> | void;
}

export function QuickCreateProgramBar({
  busy,
  atProgramLimit,
  onCreateProgram,
}: QuickCreateProgramBarProps) {
  const [name, setName] = useState('');
  const [status, setStatus] = useState<ProgramStatusOption>('active');
  const [capacityText, setCapacityText] = useState('');

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || atProgramLimit) return;
    const parsed = Number(capacityText);
    const capacity = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
    await onCreateProgram({ name: cleanName, status, capacity });
    setName('');
    setCapacityText('');
  };

  return (
    <form
      aria-label="Quick create program"
      onSubmit={handleSubmit}
      style={workbenchStyles.sectionCard}
    >
      <div style={workbenchStyles.formRow}>
        <label style={workbenchStyles.fieldCol}>
          <span style={workbenchStyles.label}>Program name</span>
          <input
            type="text"
            aria-label="New program name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Evening Tutoring"
            style={workbenchStyles.input}
          />
        </label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <span style={workbenchStyles.label}>Initial status</span>
          <div role="group" aria-label="Initial program status" style={workbenchStyles.pillGroup}>
            {DIRECTORY_STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                aria-pressed={status === opt.value}
                style={pillButtonStyle(status === opt.value)}
                onClick={() => setStatus(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <label style={{ ...workbenchStyles.fieldCol, flex: '0 1 130px' }}>
          <span style={workbenchStyles.label}>Target seats</span>
          <input
            type="number"
            min={1}
            aria-label="Initial target capacity"
            value={capacityText}
            onChange={(e) => setCapacityText(e.target.value)}
            placeholder="40"
            style={workbenchStyles.input}
          />
        </label>
        <button
          type="submit"
          disabled={busy || !name.trim() || atProgramLimit}
          style={primaryActionStyle(busy || !name.trim() || atProgramLimit)}
        >
          Create Program
        </button>
      </div>
    </form>
  );
}
