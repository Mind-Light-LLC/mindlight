/**
 * DataSidebar — Insert live data from your nonprofit into the document.
 *
 * Pulls donations, programs, team, goals, events, and outputs
 * from Supabase and lets users click to insert formatted blocks.
 */
import React, { useState } from 'react';
import {
  Database,
  DollarSign,
  Users,
  Target,
  Calendar,
  BarChart3,
  Heart,
  Building2,
  ChevronRight,
  ChevronDown,
  Rocket,
  Plus,
} from 'lucide-react';

const CATEGORIES = [
  {
    key: 'campaign',
    label: 'Campaign Data',
    icon: Rocket,
    color: 'var(--ml-color-text-primary, #2563EB)',
    items: (data, campaign) => [
      { type: 'campaign_progress', label: 'Campaign Progress', data: campaign },
    ],
  },
  {
    key: 'finance',
    label: 'Donation Summary',
    icon: DollarSign,
    color: '#22c55e',
    items: (data) =>
      data?.donations?.length > 0
        ? [
            {
              type: 'donation_summary',
              label: `Donation Summary (${data.donations.length} donors)`,
              data: data.donations,
            },
          ]
        : [],
  },
  {
    key: 'mission',
    label: 'Mission & Vision',
    icon: Heart,
    color: 'var(--ml-color-text-primary, #e74c3c)',
    items: (data) => [
      ...(data?.mission
        ? [{ type: 'mission', label: 'Mission Statement', data: data.mission }]
        : []),
      ...(data?.vision ? [{ type: 'mission', label: 'Vision Statement', data: data.vision }] : []),
    ],
  },
  {
    key: 'programs',
    label: 'Programs',
    icon: Building2,
    color: 'var(--ml-color-text-primary, #3498db)',
    items: (data) =>
      (data?.programs || []).map((p) => ({
        type: 'program',
        label: p.name,
        data: p,
      })),
  },
  {
    key: 'goals',
    label: 'Goals',
    icon: Target,
    color: 'var(--ml-color-text-primary, #9C27B0)',
    items: (data) =>
      (data?.goals || []).map((g) => ({
        type: 'goal',
        label: g.title || g.goal_text || 'Goal',
        data: g,
      })),
  },
  {
    key: 'team',
    label: 'Team Members',
    icon: Users,
    color: 'var(--ml-color-text-primary, #FF9800)',
    items: (data) =>
      (data?.team || []).map((t) => ({
        type: 'team',
        label: t.profiles?.full_name || t.role || 'Team Member',
        data: t,
      })),
  },
  {
    key: 'events',
    label: 'Events',
    icon: Calendar,
    color: 'var(--ml-color-text-primary, #00BCD4)',
    items: (data) =>
      (data?.events || []).map((e) => ({
        type: 'event',
        label: e.title || e.name || 'Event',
        data: e,
      })),
  },
  {
    key: 'outputs',
    label: 'Impact Outputs',
    icon: BarChart3,
    color: 'var(--ml-color-text-primary, #4CAF50)',
    items: (data) =>
      (data?.outputs || []).map((o) => ({
        type: 'output',
        label: `${o.quantity} ${(o.output_type || '').replace(/_/g, ' ')}`,
        data: o,
      })),
  },
];

const DataSidebar = ({ orgData, campaign, onInsert }) => {
  const [expandedCategory, setExpandedCategory] = useState(null);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.25rem',
        overflowY: 'auto',
        padding: '0.5rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          padding: '0.5rem 0.5rem 0.3rem',
          marginBottom: '0.25rem',
        }}
      >
        <Database size={14} color="#2563EB" />
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: '800',
            color: '#888',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          Insert Data
        </span>
      </div>

      {CATEGORIES.map((cat) => {
        const items = cat.items(orgData, campaign);
        const isExpanded = expandedCategory === cat.key;
        const CatIcon = cat.icon;

        return (
          <div key={cat.key}>
            <button
              onClick={() => setExpandedCategory(isExpanded ? null : cat.key)}
              style={{
                width: '100%',
                padding: '0.5rem 0.6rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: isExpanded ? 'rgba(0,0,0,0.03)' : 'transparent',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                transition: 'background 0.15s',
              }}
            >
              <div
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '6px',
                  background: `${cat.color}15`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <CatIcon size={12} color={cat.color} />
              </div>
              <span
                style={{
                  flex: 1,
                  fontSize: '0.75rem',
                  fontWeight: '600',
                  color: 'var(--ml-color-text-muted, #444)',
                  textAlign: 'left',
                }}
              >
                {cat.label}
              </span>
              <span
                style={{
                  fontSize: '0.65rem',
                  color: 'var(--ml-color-text-muted, #bbb)',
                  fontWeight: '500',
                }}
              >
                {items.length}
              </span>
              {isExpanded ? (
                <ChevronDown size={12} color="#999" />
              ) : (
                <ChevronRight size={12} color="#999" />
              )}
            </button>

            {isExpanded && (
              <div style={{ padding: '0.15rem 0 0.15rem 1.25rem' }}>
                {items.length === 0 ? (
                  <div
                    style={{
                      padding: '0.4rem 0.5rem',
                      fontSize: '0.7rem',
                      color: '#ccc',
                      fontStyle: 'italic',
                    }}
                  >
                    No data available
                  </div>
                ) : (
                  items.map((item, i) => (
                    <button
                      key={i}
                      onClick={() => onInsert(item.type, item.data)}
                      style={{
                        width: '100%',
                        padding: '0.4rem 0.5rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        background: 'transparent',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        transition: 'background 0.15s',
                        textAlign: 'left',
                      }}
                      onMouseEnter={(e) => {
                        (e.target as HTMLElement).style.background = 'rgba(37, 99, 235,0.08)';
                      }}
                      onMouseLeave={(e) => {
                        (e.target as HTMLElement).style.background = 'transparent';
                      }}
                    >
                      <Plus size={10} color="#2563EB" style={{ flexShrink: 0 }} />
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: '500',
                          color: 'var(--ml-color-text-muted, #555)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {item.label}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default DataSidebar;
