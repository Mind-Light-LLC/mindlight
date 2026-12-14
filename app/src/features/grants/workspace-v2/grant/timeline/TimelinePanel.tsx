import React, { useMemo, useState } from 'react';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';
import { GRANT_WORKSPACE_TOKENS as T } from '../../grantWorkspaceTokens';
import type { RosterRow } from '../../hooks/usePortfolioData';
import { useGrantMilestones } from '../../hooks/useGrantMilestones';
import MilestoneRow, { type MilestoneOwnerView } from './MilestoneRow';

/**
 * Timeline stage (Phase 1, data-backed): a collaborative milestone list for one
 * application, read and mutated through `useGrantMilestones` (RLS-scoped via
 * `@api`; no `@lib/supabaseClient` here). Renders each milestone with its owner
 * resolved from the org roster (the same roster the People lens reads), an
 * add-milestone affordance (title + due date + optional owner), and honest
 * loading, error, and empty states.
 *
 * Honest framing: this is the team-authored milestone list. Phil's back-timed
 * proposal (`source: 'phil'`) is a later step and is NOT produced here.
 */

export interface TimelinePanelProps {
  applicationId: string;
  nonprofitId?: string | null;
  /** Org roster (from usePortfolioData) for owner names and the owner dropdown. */
  roster?: RosterRow[];
}

interface OwnerOption {
  profileId: string;
  name: string;
}

function rosterName(member: RosterRow): string | null {
  const joined = member.profiles;
  return (
    (typeof joined?.display_name === 'string' && joined.display_name) ||
    (typeof joined?.full_name === 'string' && joined.full_name) ||
    (typeof member.full_name === 'string' && member.full_name) ||
    null
  );
}

const panelStyle: React.CSSProperties = {
  fontFamily: T.font,
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
};

const stateBoxStyle: React.CSSProperties = {
  background: T.card,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '0.85rem',
  padding: '1.5rem',
  color: T.muted,
  fontSize: '0.86rem',
  textAlign: 'center',
};

const inputStyle: React.CSSProperties = {
  background: T.card,
  color: T.ink,
  border: `1px solid ${T.borderSubtle}`,
  borderRadius: '0.5rem',
  padding: '0.4rem 0.55rem',
  fontSize: '0.82rem',
  fontFamily: T.font,
};

const TimelinePanel: React.FC<TimelinePanelProps> = ({
  applicationId,
  nonprofitId = null,
  roster = [],
}) => {
  const { milestones, loading, error, create, update, remove, reorder, saving } =
    useGrantMilestones(applicationId, nonprofitId);

  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const ownerOptions = useMemo<OwnerOption[]>(() => {
    const seen = new Set<string>();
    const options: OwnerOption[] = [];
    for (const member of roster) {
      if (!member.profile_id || seen.has(member.profile_id)) continue;
      if (member.status !== null && member.status !== 'active') continue;
      seen.add(member.profile_id);
      options.push({ profileId: member.profile_id, name: rosterName(member) ?? 'Teammate' });
    }
    options.sort((a, b) => a.name.localeCompare(b.name));
    return options;
  }, [roster]);

  const ownerById = useMemo(() => {
    const map = new Map<string, string>();
    for (const opt of ownerOptions) map.set(opt.profileId, opt.name);
    return map;
  }, [ownerOptions]);

  const ownerView = (ownerProfileId: string | null): MilestoneOwnerView => {
    if (!ownerProfileId) return { name: null, former: false };
    const name = ownerById.get(ownerProfileId);
    if (name) return { name, former: false };
    return { name: null, former: true };
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setAddError('Add a title for the milestone.');
      return;
    }
    setAddError(null);
    try {
      const nextSortOrder = milestones.reduce((mx, m) => Math.max(mx, m.sort_order), -1) + 1;
      await create({
        title: trimmed,
        due_date: dueDate ? dueDate : null,
        owner_profile_id: ownerId ? ownerId : null,
        sort_order: nextSortOrder,
      });
      setTitle('');
      setDueDate('');
      setOwnerId('');
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Could not add the milestone.');
    }
  };

  const handleMove = (id: string, dir: 'up' | 'down') => {
    const i = milestones.findIndex((m) => m.id === id);
    if (i < 0) return;
    const j = dir === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= milestones.length) return;
    const next = [...milestones];
    [next[i], next[j]] = [next[j], next[i]];
    const updates: Array<{ id: string; sort_order: number }> = [];
    next.forEach((m, idx) => {
      if (m.sort_order !== idx) updates.push({ id: m.id, sort_order: idx });
    });
    if (updates.length > 0) void reorder(updates);
  };

  return (
    <section aria-label="Timeline" data-application-id={applicationId} style={panelStyle}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h3 style={{ color: T.ink, fontSize: '1rem', fontWeight: 600, margin: 0 }}>Timeline</h3>
        <span style={{ color: T.muted, fontSize: '0.78rem' }}>
          {milestones.length > 0
            ? `${milestones.length} milestone${milestones.length === 1 ? '' : 's'}`
            : 'No milestones yet'}
        </span>
      </div>
      <p style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
        Track the milestones your team owns for this application. A proposed back-timed plan from
        Phil arrives in a later step.
      </p>

      <form
        aria-label="Add milestone"
        onSubmit={handleAdd}
        style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end' }}
      >
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', flex: 1 }}>
          <span style={{ color: T.muted, fontSize: '0.72rem' }}>Title</span>
          <input
            aria-label="Milestone title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Draft program narrative"
            style={inputStyle}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <span style={{ color: T.muted, fontSize: '0.72rem' }}>Due date</span>
          <DatePicker
            aria-label="Milestone due date"
            value={dueDate}
            onChange={(value) => setDueDate(value)}
            style={inputStyle}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <span style={{ color: T.muted, fontSize: '0.72rem' }}>Owner</span>
          <CustomSelect
            aria-label="Milestone owner"
            value={ownerId}
            onChange={(e) => setOwnerId(e.target.value)}
            style={inputStyle}
          >
            <option value="">Unassigned</option>
            {ownerOptions.map((opt) => (
              <option key={opt.profileId} value={opt.profileId}>
                {opt.name}
              </option>
            ))}
          </CustomSelect>
        </label>
        <button
          type="submit"
          disabled={saving}
          style={{
            background: T.goldSoft,
            color: T.gold,
            border: `1px solid ${T.gold}`,
            borderRadius: '0.5rem',
            padding: '0.45rem 0.9rem',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: saving ? 'default' : 'pointer',
          }}
        >
          Add milestone
        </button>
      </form>
      {addError && (
        <p role="alert" style={{ color: T.gold, fontSize: '0.78rem', margin: 0 }}>
          {addError}
        </p>
      )}

      {loading ? (
        <div role="status" style={stateBoxStyle}>
          Loading milestones...
        </div>
      ) : error ? (
        <div role="alert" style={{ ...stateBoxStyle, color: T.gold }}>
          Could not load milestones: {error}
        </div>
      ) : milestones.length === 0 ? (
        <div role="status" style={stateBoxStyle}>
          No milestones yet. Add the first one above.
        </div>
      ) : (
        <ul
          aria-label="Milestones"
          style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '0.6rem' }}
        >
          {milestones.map((milestone, index) => (
            <MilestoneRow
              key={milestone.id}
              milestone={milestone}
              owner={ownerView(milestone.owner_profile_id)}
              ownerOptions={ownerOptions}
              disabled={saving}
              isFirst={index === 0}
              isLast={index === milestones.length - 1}
              onPatch={(id, patch) => {
                void update(id, patch);
              }}
              onRemove={(id) => {
                void remove(id);
              }}
              onMoveUp={(id) => handleMove(id, 'up')}
              onMoveDown={(id) => handleMove(id, 'down')}
            />
          ))}
        </ul>
      )}
    </section>
  );
};

export default TimelinePanel;
