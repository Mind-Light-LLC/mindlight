import type React from 'react';
import type { LucideIcon } from 'lucide-react';
import type { SelectVariant } from './selectSkin';

export type CustomSelectValue = string | number;

export interface CustomSelectOption {
  label: React.ReactNode;
  value: CustomSelectValue;
  icon?: LucideIcon;
  disabled?: boolean;
}

/**
 * Change payload handed to `onChange`. Modeled after a native change event so
 * the common `(e) => e.target.value` consumer pattern keeps working. `name`
 * is included when the `name` prop is set, so shared handlers that key off
 * `e.target.name` (a common pattern for multi-field forms) keep working too.
 */
export interface CustomSelectChangeEvent {
  target: { value: string; name?: string };
}

export interface CustomSelectProps {
  value?: CustomSelectValue;
  defaultValue?: CustomSelectValue;
  onChange: (event: CustomSelectChangeEvent) => void;
  options?: CustomSelectOption[];
  placeholder?: string;
  style?: React.CSSProperties;
  className?: string;
  menuStyle?: React.CSSProperties;
  iconClassName?: string;
  required?: boolean;
  disabled?: boolean;
  name?: string;
  id?: string;
  /**
   * `field` (default) is a form control: bordered and filled, for modals,
   * wizards, and anything sitting next to an `<input>`.
   *
   * `inline` is a context switcher — a program picker, a period picker, the
   * control at the head of a table. No box at rest; a soft ground on
   * hover/focus and the workspace accent when open. Prefer it on toolbars.
   *
   * `chip` is a filter: quiet at rest, accent-filled once `active` says it is
   * narrowing something.
   */
  variant?: SelectVariant;
  /**
   * Chip variant only: is this control currently filtering? The caller decides,
   * because only the caller knows that a value like "all statuses" means "off".
   */
  active?: boolean;
  /**
   * Static text shown before the value, e.g. `Sort` in "Sort: deadline". Lets a
   * filter bar name its controls without baking the noun into every option label.
   */
  label?: string;
  'aria-label'?: string;
  'data-testid'?: string;
  children?: React.ReactNode;
}
