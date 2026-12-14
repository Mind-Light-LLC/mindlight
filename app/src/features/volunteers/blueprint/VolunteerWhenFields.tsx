import TimePicker from '@components/ui/TimePicker';
import { DateField } from '@features/creation-studio';
import { ERROR_TEXT_STYLE, FIELD_STYLE, LABEL_STYLE } from './composerStyles';
import type { VolunteerOpportunityDraftPayload } from './volunteerOpportunityDraftContract';

/**
 * Start and end, each a date plus an optional wall-clock time.
 *
 * Start and end use the shared calendar and time picker, the same controls
 * the rest of the workspace uses. Both are buttons with quick picks. There is
 * no place to type a date or a time.
 */
export interface VolunteerWhenFieldsProps {
  draft: VolunteerOpportunityDraftPayload;
  // eslint-disable-next-line no-unused-vars
  patch: (partial: Partial<VolunteerOpportunityDraftPayload>) => void;
  // eslint-disable-next-line no-unused-vars
  fieldError: (field: string) => string | undefined;
}

export function VolunteerWhenFields({
  draft,
  patch,
  fieldError,
}: VolunteerWhenFieldsProps): JSX.Element {
  return (
    <>
      <DateField
        label="Start date"
        id="opportunity-start-date"
        value={draft.start_date}
        onChange={(value) => patch({ start_date: value })}
      />
      <TimeField
        label="Start time"
        id="opportunity-start-time"
        value={draft.start_time}
        error={fieldError('start_time')}
        onChange={(start_time) => patch({ start_time })}
      />

      <DateField
        label="End date"
        id="opportunity-end-date"
        value={draft.end_date}
        onChange={(value) => patch({ end_date: value })}
      />
      <TimeField
        label="End time"
        id="opportunity-end-time"
        value={draft.end_time}
        error={fieldError('end_time')}
        onChange={(end_time) => patch({ end_time })}
      />

      {fieldError('end_date') ? (
        <span role="alert" style={ERROR_TEXT_STYLE}>
          {fieldError('end_date')}
        </span>
      ) : null}
    </>
  );
}

interface TimeFieldProps {
  label: string;
  id: string;
  value: string | null;
  error?: string;
  // eslint-disable-next-line no-unused-vars
  onChange: (value: string | null) => void;
}

function TimeField({ label, id, value, error, onChange }: TimeFieldProps): JSX.Element {
  return (
    <div style={FIELD_STYLE}>
      <label htmlFor={id} style={LABEL_STYLE}>
        {label}
      </label>
      <TimePicker
        id={id}
        value={value ?? ''}
        aria-label={label}
        onChange={(next) => onChange(next || null)}
      />
      {error ? <span style={ERROR_TEXT_STYLE}>{error}</span> : null}
    </div>
  );
}
