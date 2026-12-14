import { fireEvent, screen } from '@testing-library/react';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Choose a YYYY-MM-DD through the open DatePicker. Tests use this instead of typing. */
export function pickCalendarDate(trigger: HTMLElement, iso: string): void {
  const [year, month, day] = iso.split('-');
  const monthName = MONTHS[Number(month) - 1];
  if (!year || !monthName || !day) throw new Error(`Not a calendar date: ${iso}`);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('combobox', { name: 'Year' }));
  fireEvent.click(screen.getByRole('option', { name: year }));
  fireEvent.click(screen.getByRole('combobox', { name: 'Month' }));
  fireEvent.click(screen.getByRole('option', { name: monthName }));
  const dayLabel = String(Number(day));
  const dayButton = screen
    .getAllByRole('button')
    .find((button) => button.textContent?.trim() === dayLabel);
  if (!dayButton) throw new Error(`No day button for ${dayLabel}`);
  fireEvent.click(dayButton);
}
