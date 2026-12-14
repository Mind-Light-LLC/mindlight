import type { CSSProperties } from 'react';
import {
  controlFieldStyle,
  controlLabelStyle,
  controlInputStyle,
  controlHintBlockStyle,
  controlErrorStyle,
  chipBaseStyle,
  selectedChipStyle as kitSelectedChipStyle,
} from '@features/creation-studio';

/**
 * Field styles for the volunteer composer.
 *
 * THESE ARE NOW THE KIT'S, NOT A COPY OF THEM. This file used to redeclare the
 * whole block, and its own header said why: the styles module "is not exported
 * from the kit's barrel, and deep imports are not allowed". That was true, and
 * the cost was that Programs, Campaigns and Volunteers each carried a
 * byte-identical copy. When the frozen ink in it turned out to render at about
 * 1:1 on the evening ground, the same defect existed in three files.
 *
 * The barrel exports them now, so these are re-exports under the names this
 * feature already uses. The accent is still always passed in by the caller.
 */
export const FIELD_STYLE: CSSProperties = controlFieldStyle;
export const LABEL_STYLE: CSSProperties = controlLabelStyle;
export const INPUT_STYLE: CSSProperties = controlInputStyle;
export const HINT_STYLE: CSSProperties = controlHintBlockStyle;
export const ERROR_TEXT_STYLE: CSSProperties = controlErrorStyle;
export const CHIP_STYLE: CSSProperties = chipBaseStyle;

/** A chip in its selected state, tinted by the workspace accent. */
export function selectedChipStyle(accent: string): CSSProperties {
  return kitSelectedChipStyle(accent);
}

/** How many of a section's fields carry a value. Drives the "n set" badge. */
export function countFilled(...values: unknown[]): number {
  return values.filter(
    (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length),
  ).length;
}
