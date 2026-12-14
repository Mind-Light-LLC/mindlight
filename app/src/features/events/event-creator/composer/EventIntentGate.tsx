import React from 'react';
import { Calendar, Sparkles, Users, Presentation, History, ArrowRight } from 'lucide-react';
import {
  EVENT_INTENT_CHOICES,
  type EventIntentChoiceId,
  type PastEventItem,
} from './eventOrgDraft';
import { ExternalEventImportCard } from './ExternalEventImportCard';

export interface EventIntentGateProps {
  orgName: string;
  accent: string;
  selectedChoice: EventIntentChoiceId;
  pastEvents: PastEventItem[];
  loadingPastEvents: boolean;
  onSelectChoice: (choice: EventIntentChoiceId) => void;
  onDraftWithPhil: () => void;
  onStartBlank: () => void;
  onSeedFromPast: (event: PastEventItem) => void;
  onConnectPlatform?: (platformId: string, organizerUrl: string) => void;
}

function choiceIcon(id: EventIntentChoiceId) {
  if (id === 'community_volunteer') return <Users size={18} />;
  if (id === 'workshop_session') return <Presentation size={18} />;
  return <Sparkles size={18} />;
}

function formatShortDate(iso: string | null): string {
  if (!iso) return 'Prior event';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Prior event';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ms));
}

export const EventIntentGate: React.FC<EventIntentGateProps> = ({
  orgName,
  accent,
  selectedChoice,
  pastEvents,
  loadingPastEvents,
  onSelectChoice,
  onDraftWithPhil,
  onStartBlank,
  onSeedFromPast,
  onConnectPlatform,
}) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: accent,
        }}
      >
        Step 1 of 2 · Tailored for {orgName}
      </span>
      <h2
        style={{
          margin: 0,
          fontSize: 22,
          fontWeight: 600,
          color: 'var(--ml-color-text-primary)',
          lineHeight: 1.25,
        }}
      >
        What type of event are you having?
      </h2>
      <p style={{ margin: 0, fontSize: 13, color: 'var(--ml-color-text-muted)' }}>
        Pick the shape of the gathering and Phil will draft the title, details, and setup from what{' '}
        {orgName} actually does, or start from a past event below.
      </p>
    </div>

    <div
      role="radiogroup"
      aria-label="What type of event are you having?"
      style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      {EVENT_INTENT_CHOICES.map((choice) => {
        const active = choice.id === selectedChoice;
        return (
          <button
            key={choice.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelectChoice(choice.id)}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              padding: '14px 16px',
              borderRadius: 12,
              border: active ? `1.5px solid ${accent}` : '1px solid var(--ml-color-border-subtle)',
              background: active ? 'var(--ml-color-bg-elevated)' : 'var(--ml-color-surface-card)',
              textAlign: 'left',
              cursor: 'pointer',
            }}
          >
            <span
              style={{
                color: active ? accent : 'var(--ml-color-text-muted)',
                marginTop: 2,
                flexShrink: 0,
              }}
            >
              {choiceIcon(choice.id)}
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{ fontSize: 14, fontWeight: 600, color: 'var(--ml-color-text-primary)' }}
                >
                  {choice.title}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'var(--ml-color-bg-app)',
                    color: active ? accent : 'var(--ml-color-text-muted)',
                    border: '1px solid var(--ml-color-border-subtle)',
                  }}
                >
                  {choice.badge}
                </span>
              </span>
              <span
                style={{
                  display: 'block',
                  marginTop: 4,
                  fontSize: 12,
                  color: 'var(--ml-color-text-muted)',
                  lineHeight: 1.4,
                }}
              >
                {choice.description}
              </span>
            </span>
          </button>
        );
      })}
    </div>

    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <button
        type="button"
        onClick={onDraftWithPhil}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '10px 18px',
          borderRadius: 999,
          border: 'none',
          background: accent,
          color: 'var(--ml-color-bg-app)',
          fontSize: 13,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        <Sparkles size={15} />
        Draft with Phil
      </button>
      <button
        type="button"
        onClick={onStartBlank}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '10px 16px',
          borderRadius: 999,
          border: '1px solid var(--ml-color-border-subtle)',
          background: 'var(--ml-color-surface-card)',
          color: 'var(--ml-color-text-primary)',
          fontSize: 13,
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        Start blank
        <ArrowRight size={14} />
      </button>
    </div>

    <div
      style={{
        borderTop: '1px solid var(--ml-color-border-subtle)',
        paddingTop: 18,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <History size={15} style={{ color: accent }} />
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-text-primary)',
          }}
        >
          Previous events
        </span>
        <span style={{ fontSize: 12, color: 'var(--ml-color-text-muted)' }}>
          Reuse a past event (dates bumped forward, RSVPs reset to 0)
        </span>
      </div>

      {loadingPastEvents ? (
        <div style={{ fontSize: 12, color: 'var(--ml-color-text-muted)' }}>
          Loading previous events...
        </div>
      ) : pastEvents.length > 0 ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
            gap: 10,
          }}
        >
          {pastEvents.map((evt) => (
            <button
              key={evt.id}
              type="button"
              onClick={() => onSeedFromPast(evt)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: '12px 14px',
                borderRadius: 10,
                border: '1px solid var(--ml-color-border-subtle)',
                background: 'var(--ml-color-surface-card)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <span
                style={{ fontSize: 13, fontWeight: 600, color: 'var(--ml-color-text-primary)' }}
              >
                {evt.title}
              </span>
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11,
                  color: 'var(--ml-color-text-muted)',
                }}
              >
                <Calendar size={12} />
                {formatShortDate(evt.eventDate)}
                {evt.attendees > 0 ? ` · ${evt.attendees} RSVPs` : ''}
              </span>
              <span style={{ fontSize: 11, fontWeight: 600, color: accent }}>
                Use as starting point
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div
          style={{
            padding: '12px 14px',
            borderRadius: 10,
            border: '1px dashed var(--ml-color-border-subtle)',
            background: 'var(--ml-color-surface-card)',
            fontSize: 12,
            color: 'var(--ml-color-text-muted)',
          }}
        >
          No previous Mind Light events yet. Connect Eventbrite, Luma, Givebutter, or Meetup below
          to bring in your past events automatically.
        </div>
      )}

      <ExternalEventImportCard accent={accent} onConnectPlatform={onConnectPlatform} />
    </div>
  </div>
);
