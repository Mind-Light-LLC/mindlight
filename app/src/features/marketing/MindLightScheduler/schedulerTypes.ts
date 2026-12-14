import type { CalendlyAvailableSlot } from '@api';

export type SchedulerTone = 'night' | 'light' | 'auto';

export interface SchedulerDayGroup {
  dateKey: string;
  weekdayShort: string;
  monthDayLabel: string;
  fullDateLabel: string;
  slots: Array<CalendlyAvailableSlot & { timeLabel: string }>;
}

export interface MindLightSchedulerProps {
  calendlyUrl: string;
  title?: string;
  subtitle?: string;
  badgeLabel?: string;
  tone?: SchedulerTone;
  onClose?: () => void;
  closeLabel?: string;
  hideHeader?: boolean;
  defaultName?: string;
  defaultEmail?: string;
  defaultOrganization?: string;
  ariaLabel?: string;
  /** Retained for backwards compatibility with callers; native scheduler never renders an iframe. */
  iframeTitle?: string;
  className?: string;
}

export type SchedulerStatus = 'loading' | 'ready' | 'empty' | 'error' | 'confirmed';
