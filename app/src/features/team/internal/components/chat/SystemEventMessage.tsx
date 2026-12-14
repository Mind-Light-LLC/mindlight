import React from 'react';
import {
  Gift,
  CalendarClock,
  Send,
  Award,
  ClipboardList,
  CheckCircle2,
  Ticket,
  TrendingUp,
  UserPlus,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  SYSTEM_EVENT_PRESENTATION,
  type TeamSystemEvent,
  type SystemEventTone,
} from '../../../utils/teamSystemEvents';
import EntityChip from './EntityChip';

const ICON_BY_KEY: Record<string, LucideIcon> = {
  gift: Gift,
  deadline: CalendarClock,
  send: Send,
  award: Award,
  task: ClipboardList,
  check: CheckCircle2,
  ticket: Ticket,
  trending: TrendingUp,
  member: UserPlus,
  phil: Sparkles,
};

const TONE_COLOR: Record<SystemEventTone, string> = {
  positive: 'var(--ml-color-success)',
  info: 'var(--team-accent, #6366f1)',
  warning: 'var(--ml-color-warning)',
  neutral: 'var(--ml-color-accent-gold)',
};

const formatTime = (iso: string | undefined) => {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

type SystemEventMessageProps = {
  event: TeamSystemEvent;
  createdAt?: string;
};

/** Rich activity-feed row: icon + summary + optional entity chip. */
const SystemEventMessage = ({ event, createdAt }: SystemEventMessageProps) => {
  const presentation = SYSTEM_EVENT_PRESENTATION[event.kind];
  const Icon = ICON_BY_KEY[presentation.icon] ?? Sparkles;
  const color = TONE_COLOR[presentation.tone];

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.6rem',
        padding: '0.5rem 0.75rem',
        margin: '0.15rem 0',
        background: `${color}0f`,
        border: `1px solid ${color}26`,
        borderRadius: 12,
      }}
    >
      <div
        style={{
          width: 26,
          height: 26,
          borderRadius: 8,
          background: `${color}22`,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Icon size={15} />
      </div>

      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.5rem',
        }}
      >
        <span
          style={{
            fontSize: '0.8rem',
            color: 'var(--ml-color-text-primary, var(--ml-color-text-primary))',
            fontWeight: 600,
          }}
        >
          {event.title}
        </span>
        {event.entity && <EntityChip chip={event.entity} />}
      </div>

      <span
        style={{
          fontSize: '0.62rem',
          color: 'var(--ml-color-text-muted, var(--ml-color-text-muted))',
          flexShrink: 0,
        }}
      >
        {formatTime(event.at ?? createdAt)}
      </span>
    </motion.div>
  );
};

export default SystemEventMessage;
