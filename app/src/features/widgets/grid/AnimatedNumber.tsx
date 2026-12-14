/**
 * A number on a card face (spec.md, "Libraries"). When the card's data changes the
 * digits roll to the new value, and they stand still for a person who has asked for
 * less motion. The written value is its accessible name, so a screen reader hears the
 * number and not the digits turning.
 */
import NumberFlow from '@number-flow/react';
import type { Format } from '@number-flow/react';

export interface AnimatedNumberProps {
  /** The number the record holds. A card with no number shows its empty state, not this. */
  value: number;
  /** How it is written, for example `{ style: 'currency', currency: 'USD' }`. */
  format?: Format;
  /** Words set before or after the number, such as a unit. They move with the digits. */
  prefix?: string;
  suffix?: string;
  locales?: Intl.LocalesArgument;
  className?: string;
}

export function AnimatedNumber({ value, locales = 'en-US', ...rest }: AnimatedNumberProps) {
  // Something that is not a number is never written as one.
  if (!Number.isFinite(value)) return null;
  return <NumberFlow value={value} locales={locales} respectMotionPreference {...rest} />;
}
