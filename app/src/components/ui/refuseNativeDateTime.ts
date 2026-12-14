import type { HTMLInputTypeAttribute } from 'react';

const NATIVE_DATE_TIME = new Set(['date', 'time', 'datetime-local']);

/** Text entry types. Date and time are chosen with DatePicker and TimePicker. */
export type TextEntryType = Exclude<HTMLInputTypeAttribute, 'date' | 'time' | 'datetime-local'>;

export function refuseNativeDateTimeType(type: string | undefined): void {
  if (type && NATIVE_DATE_TIME.has(type)) {
    throw new Error(
      `Text fields cannot use type="${type}". Use DatePicker or TimePicker so a date or time is chosen, not typed.`,
    );
  }
}
