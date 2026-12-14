import React, { useState, useEffect, useCallback } from 'react';
import { UserPlus, Search, Upload, Loader2 } from 'lucide-react';
import api from '@api/client';
import { teamApi } from '@api';
import CustomSelect from '@components/ui/CustomSelect';
import VolunteerImportModal from './VolunteerImportModal';
import VolunteerRow from './people-subtab/VolunteerRow';
import { EmptyState } from '@components/ui/EmptyState';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import directory from './people-subtab/directoryTable.module.css';

export interface PeopleSubtabProps {
  nonprofitId?: string;
  team?: Array<{
    id?: string;
    role?: string | null;
    status?: string | null;
    full_name?: string | null;
    invite_email?: string | null;
    total_hours?: number | null;
    phone?: string | null;
    profiles?: { full_name?: string | null; email?: string | null } | null;
  }>;
  onInviteVolunteer?: () => void;
}

// ── Main People Subtab ──────────────────────────────────────────────────────
const PeopleSubtab = ({ nonprofitId, team = [], onInviteVolunteer }: PeopleSubtabProps) => {
  const [volunteers, setVolunteers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [importModalOpen, setImportModalOpen] = useState(false);

  const fetchVolunteers = useCallback(async () => {
    if (!nonprofitId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      let query = api.supabase
        .from('volunteer_people')
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false });

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const [{ data, error }, workspaceRes] = await Promise.all([
        query,
        teamApi.listVolunteers(nonprofitId).catch(() => ({ data: [] })),
      ]);

      const merged = error ? [] : [...(data || [])];
      const byEmail = new Map(
        merged.filter((r) => r.email).map((r) => [String(r.email).toLowerCase(), r]),
      );

      for (const m of team) {
        if (m.status !== 'active' || !['volunteer', 'intern'].includes(String(m.role || ''))) {
          continue;
        }
        const email = (m.profiles?.email || m.invite_email || '').toLowerCase();
        if (email && byEmail.has(email)) {
          byEmail.get(email).hasWorkspaceAccess = true;
        } else if (statusFilter === 'all' || statusFilter === 'active') {
          merged.push({
            id: m.id || `team-vol-${email || merged.length}`,
            full_name: m.profiles?.full_name || m.full_name || email || 'Volunteer',
            email: m.profiles?.email || m.invite_email || null,
            phone: m.phone || null,
            role: m.role || 'volunteer',
            total_hours: m.total_hours || 0,
            status: 'active',
            hasWorkspaceAccess: true,
          });
        }
      }

      for (const w of workspaceRes?.data || []) {
        const email = (w.profiles?.email || w.email || '').toLowerCase();
        const rowStatus = w.status || 'active';
        if (email && byEmail.has(email)) {
          byEmail.get(email).hasWorkspaceAccess = true;
        } else if (statusFilter === 'all' || statusFilter === rowStatus) {
          merged.push({
            id: w.id,
            full_name: w.profiles?.full_name || w.email || 'Volunteer',
            email: w.profiles?.email || w.email || null,
            role: 'volunteer',
            total_hours: 0,
            status: rowStatus,
            hasWorkspaceAccess: true,
          });
        }
      }

      setVolunteers(merged);
    } catch (err) {
      console.error('Failed to fetch volunteers:', err);
      setVolunteers([]);
    } finally {
      setLoading(false);
    }
  }, [nonprofitId, statusFilter, team]);

  useEffect(() => {
    fetchVolunteers();
  }, [fetchVolunteers]);

  // Client-side search filter
  const filtered = volunteers.filter((v) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      (v.full_name || '').toLowerCase().includes(q) ||
      (v.first_name || '').toLowerCase().includes(q) ||
      (v.last_name || '').toLowerCase().includes(q) ||
      (v.email || '').toLowerCase().includes(q) ||
      (v.phone || '').toLowerCase().includes(q) ||
      (v.role || '').toLowerCase().includes(q)
    );
  });

  return (
    <section
      aria-label="Volunteer people"
      style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            letterSpacing: '0.12em',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          PEOPLE · {volunteers.length}
        </div>
        <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
          hours, programs, iPhone verification for Phil
        </div>
      </div>

      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            flex: 1,
            minWidth: '250px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: 'var(--ml-glass-surface-bg, #fff)',
              border: '1px solid var(--ml-color-border-subtle, #eaeaea)',
              borderRadius: '10px',
              padding: '0.6rem 1rem',
              flex: 1,
              maxWidth: '350px',
            }}
          >
            <Search size={16} color="#999" />
            <input
              type="text"
              placeholder="Search volunteers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: '0.85rem',
                width: '100%',
                fontFamily: '"Manrope", sans-serif',
              }}
            />
          </div>

          <CustomSelect
            variant="inline"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="pending">Pending</option>
            <option value="archived">Archived</option>
          </CustomSelect>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            onClick={() => setImportModalOpen(true)}
            style={{
              padding: '0.6rem 1.2rem',
              background: 'var(--ml-accent-volunteers, #7c3aed)',
              color: '#fff',
              border: 'none',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Upload size={14} /> Import
          </button>
          <button
            type="button"
            onClick={onInviteVolunteer ?? (() => setImportModalOpen(true))}
            style={{
              padding: '0.6rem 1.2rem',
              background: 'var(--ml-glass-surface-bg, #fff)',
              color: 'var(--ml-color-text-primary, #333)',
              border: '1px solid var(--ml-color-border-subtle, #eaeaea)',
              borderRadius: '10px',
              fontWeight: '700',
              fontSize: '0.8rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <UserPlus size={14} /> Add volunteer
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#888' }}>
          <Loader2 size={24} className="spin" style={{ marginBottom: '0.5rem' }} />
          <p style={{ fontSize: '0.85rem' }}>Loading volunteer directory...</p>
          <style>{`.spin { animation: spin 1s linear infinite; } @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
        </div>
      ) : filtered.length === 0 && !searchQuery ? (
        <EmptyState
          icon={UserPlus}
          surface="light"
          accent={DASHBOARD_TAB_ACCENTS.volunteers}
          title="Build your volunteer base"
          description="Import your existing volunteer list from a CSV, Excel spreadsheet, or connect your Google Workspace to pull from Sheets."
          primaryAction={{
            label: 'Import volunteers',
            icon: Upload,
            onClick: () => setImportModalOpen(true),
          }}
        />
      ) : (
        <div className={directory.table}>
          <div className={`${directory.grid} ${directory.head}`}>
            <span>Name</span>
            <span>Contact</span>
            <span>Role</span>
            <span>Hours</span>
            <span>Status</span>
            <span></span>
          </div>

          {/* Rows */}
          {filtered.length > 0 ? (
            filtered.map((v) => <VolunteerRow key={v.id} volunteer={v} />)
          ) : (
            <div
              style={{ padding: '2rem', textAlign: 'center', color: '#888', fontSize: '0.9rem' }}
            >
              No volunteers match your search.
            </div>
          )}

          {/* Footer */}
          <div
            style={{
              padding: '0.75rem 1.5rem',
              borderTop: '1px solid var(--ml-color-border-subtle, #f0f0f0)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.8rem',
              color: '#888',
            }}
          >
            <span>
              Showing {filtered.length} of {volunteers.length} volunteers
            </span>
          </div>
        </div>
      )}

      {/* Import Modal */}
      <VolunteerImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        nonprofitId={nonprofitId}
        onImportComplete={fetchVolunteers}
      />
    </section>
  );
};

export default PeopleSubtab;
