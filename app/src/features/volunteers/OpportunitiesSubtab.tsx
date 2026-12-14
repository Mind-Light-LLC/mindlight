import { useState, useEffect, useCallback, useMemo, type CSSProperties } from 'react';
import { Sparkles, Plus, Search, Loader2 } from 'lucide-react';
import { api, volunteerOpportunitiesApi } from '@api';
import { slugifyOrgName } from '@lib/publicProfileRoutes';
import { displayVolunteerSignupUrl, volunteerSignupUrl } from '@features/volunteer-public';
import { OpportunityCreateSheet } from './blueprint/OpportunityCreateSheet';
import { FONT } from './opportunities-subtab/constants';
import { OpportunityCard, type OpportunityCardData } from './opportunities-subtab/OpportunityCard';
import SignupPageCard from './promote-subtab/SignupPageCard';

interface OpportunitiesSubtabProps {
  nonprofit?: { id?: string; name?: string | null } | null;
}

const MAX_OPPORTUNITIES_QUERY = 200;
const STATUS_FILTERS = ['all', 'active', 'draft', 'completed'] as const;

const S: Record<string, CSSProperties> = {
  root: { display: 'flex', flexDirection: 'column', gap: '2rem', fontFamily: FONT },
  rowBetween: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '1rem',
  },
  eyebrow: {
    fontSize: '11px',
    fontWeight: 700,
    letterSpacing: '0.12em',
    color: 'var(--ml-color-text-muted)',
  },
  subtitle: {
    margin: '0.35rem 0 0',
    fontSize: '0.85rem',
    color: 'var(--ml-color-text-muted)',
    fontFamily: FONT,
    lineHeight: '1.5',
  },
  primaryBtn: {
    padding: '0.65rem 1.4rem',
    background: 'var(--ml-accent-volunteers)',
    color: '#fff',
    border: 'none',
    borderRadius: '12px',
    fontSize: '0.82rem',
    fontWeight: 800,
    cursor: 'pointer',
    fontFamily: FONT,
    display: 'flex',
    alignItems: 'center',
    gap: '0.45rem',
  },
  alert: {
    padding: '0.75rem 1rem',
    borderRadius: '10px',
    border: '1px solid var(--ml-color-danger)',
    color: 'var(--ml-color-danger)',
    fontSize: '0.82rem',
    fontWeight: 600,
  },
  searchBox: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    background: 'var(--ml-glass-surface-bg)',
    border: '1px solid var(--ml-color-border-subtle)',
    borderRadius: '10px',
    padding: '0.55rem 0.9rem',
    flex: 1,
    maxWidth: '350px',
  },
  searchInput: {
    border: 'none',
    outline: 'none',
    background: 'transparent',
    color: 'var(--ml-color-text-primary)',
    fontSize: '0.82rem',
    width: '100%',
    fontFamily: FONT,
  },
  emptyWrap: {
    textAlign: 'center',
    padding: '4rem 2rem',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '1.5rem',
  },
  emptyIcon: {
    width: '80px',
    height: '80px',
    borderRadius: '50%',
    background: 'color-mix(in srgb, var(--ml-accent-volunteers) 12%, transparent)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: '1rem',
  },
  publicAsk: {
    borderRadius: '22px',
    padding: '20px 24px 22px',
    background: 'var(--ml-color-surface-card)',
    border: '1px solid var(--ml-color-border-subtle)',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  publicUrlRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '10px 12px',
    borderRadius: '12px',
    background: 'var(--ml-glass-surface-bg)',
  },
};

const OpportunitiesSubtab = ({ nonprofit }: OpportunitiesSubtabProps) => {
  const nonprofitId = nonprofit?.id;
  const [opportunities, setOpportunities] = useState<OpportunityCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [createModal, setCreateModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const orgRef = useMemo(
    () => slugifyOrgName(nonprofit?.name ?? '') || nonprofitId || '',
    [nonprofit?.name, nonprofitId],
  );
  const origin = typeof window === 'undefined' ? undefined : window.location.origin;
  const signupUrl = useMemo(() => volunteerSignupUrl(orgRef, origin), [orgRef, origin]);

  const fetchOpportunities = useCallback(async () => {
    if (!nonprofitId) return;
    setLoading(true);
    try {
      let query = api.supabase
        .from('volunteer_opportunities')
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(MAX_OPPORTUNITIES_QUERY);
      if (statusFilter !== 'all') query = query.eq('status', statusFilter);
      const { data, error } = await query;
      if (error) {
        console.warn('[Opportunities] query error:', error.message);
        setActionError(error.message);
        setOpportunities([]);
      } else {
        setOpportunities((data as OpportunityCardData[]) || []);
      }
    } catch (err) {
      console.error('[Opportunities] fetch error:', err);
      setActionError(err instanceof Error ? err.message : 'Could not load opportunities.');
      setOpportunities([]);
    } finally {
      setLoading(false);
    }
  }, [nonprofitId, statusFilter]);

  useEffect(() => {
    void fetchOpportunities();
  }, [fetchOpportunities]);

  const handleToggleStatus = useCallback(
    async (opp: OpportunityCardData) => {
      if (!opp.id) return;
      const nextStatus = opp.status === 'active' ? 'draft' : 'active';
      setUpdatingId(opp.id);
      setActionError(null);
      const result = await volunteerOpportunitiesApi.update(opp.id, { status: nextStatus });
      setUpdatingId(null);
      if (result.error) {
        setActionError(
          result.error instanceof Error
            ? result.error.message
            : 'Could not update volunteer opportunity status.',
        );
        return;
      }
      await fetchOpportunities();
    },
    [fetchOpportunities],
  );

  const filtered = opportunities.filter((o) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return [o.title, o.description, o.category, o.location, o.address].some((v) =>
      (v || '').toLowerCase().includes(q),
    );
  });

  const activeCount = opportunities.filter((o) => o.status === 'active').length;

  return (
    <div style={S.root}>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      <div style={S.rowBetween}>
        <div>
          <div style={S.eyebrow}>OPPORTUNITIES · {activeCount} OPEN</div>
          <p style={S.subtitle}>
            Shifts and standing roles with filled-of-total, and the public ask.
          </p>
        </div>
        <button type="button" onClick={() => setCreateModal(true)} style={S.primaryBtn}>
          <Plus size={16} />
          Create Opportunity
        </button>
      </div>

      {actionError && (
        <div role="alert" style={S.alert}>
          {actionError}
        </div>
      )}

      <div style={{ ...S.rowBetween, gap: '0.75rem' }}>
        <div style={S.searchBox}>
          <Search size={15} color="var(--ml-color-text-muted)" />
          <input
            type="text"
            placeholder="Search opportunities..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={S.searchInput}
          />
        </div>

        <div style={{ display: 'flex', gap: '0.35rem' }}>
          {STATUS_FILTERS.map((s) => {
            const active = statusFilter === s;
            return (
              <button
                type="button"
                key={s}
                onClick={() => setStatusFilter(s)}
                style={{
                  padding: '0.4rem 0.8rem',
                  borderRadius: '8px',
                  border: active
                    ? '1.5px solid var(--ml-accent-volunteers)'
                    : '1.5px solid var(--ml-color-border-subtle)',
                  background: active
                    ? 'color-mix(in srgb, var(--ml-accent-volunteers) 10%, transparent)'
                    : 'var(--ml-glass-surface-bg)',
                  color: active ? 'var(--ml-accent-volunteers)' : 'var(--ml-color-text-muted)',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontFamily: FONT,
                  textTransform: 'capitalize',
                }}
              >
                {s}
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '4rem', color: 'var(--ml-color-text-muted)' }}>
          <Loader2
            size={28}
            color="var(--ml-accent-volunteers)"
            style={{ animation: 'spin 1s linear infinite' }}
          />
          <div style={{ marginTop: '0.75rem', fontSize: '0.9rem', fontWeight: 600 }}>
            Loading opportunities...
          </div>
        </div>
      ) : filtered.length === 0 && !searchQuery ? (
        <div style={S.emptyWrap}>
          <div style={S.emptyIcon}>
            <Sparkles size={36} color="var(--ml-accent-volunteers)" />
          </div>
          <div>
            <h3
              style={{
                fontSize: '1.3rem',
                fontWeight: 800,
                color: 'var(--ml-color-text-primary)',
                marginBottom: '0.5rem',
              }}
            >
              No Opportunities Yet
            </h3>
            <p
              style={{
                color: 'var(--ml-color-text-muted)',
                fontSize: '0.95rem',
                maxWidth: '400px',
                lineHeight: '1.6',
              }}
            >
              Create your first volunteer opportunity to start recruiting help for your
              organization.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateModal(true)}
            style={{ ...S.primaryBtn, padding: '0.9rem 2rem', fontSize: '0.9rem' }}
          >
            <Plus size={18} /> Create Your First Opportunity
          </button>
        </div>
      ) : (
        <div style={S.grid}>
          {filtered.map((opp) => (
            <OpportunityCard
              key={opp.id}
              opportunity={opp}
              nonprofitId={nonprofitId}
              isUpdating={updatingId === opp.id}
              onToggleStatus={handleToggleStatus}
            />
          ))}
          {filtered.length === 0 && searchQuery && (
            <div
              style={{
                gridColumn: '1 / -1',
                padding: '2rem',
                textAlign: 'center',
                color: 'var(--ml-color-text-muted)',
                fontSize: '0.9rem',
              }}
            >
              No opportunities match your search.
            </div>
          )}
        </div>
      )}

      <section aria-label="Public page" style={S.publicAsk}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <div style={S.eyebrow}>THE PUBLIC ASK</div>
          <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
            Public volunteer signup page
          </div>
        </div>
        <div style={S.publicUrlRow}>
          <div style={{ flex: '1 1 auto', minWidth: 0 }}>
            <div
              style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ml-color-text-primary)' }}
            >
              {displayVolunteerSignupUrl(signupUrl)}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
              Lists open opportunities. Share your public page so volunteers can sign up.
            </div>
          </div>
          {orgRef && (
            <a
              href={`/nonprofit/${orgRef}`}
              style={{
                fontSize: '12.5px',
                fontWeight: 600,
                color: 'var(--ml-color-text-muted)',
                textDecoration: 'none',
              }}
            >
              Profile
            </a>
          )}
        </div>
        <SignupPageCard
          signupUrl={signupUrl}
          orgRef={orgRef}
          orgName={nonprofit?.name ?? undefined}
          origin={origin}
        />
        <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
          Sign-ups submitted on the public page appear under each opportunity card above.
        </div>
      </section>

      <OpportunityCreateSheet
        isOpen={createModal}
        onClose={() => setCreateModal(false)}
        nonprofitId={nonprofitId}
        opportunities={opportunities}
        onCreated={fetchOpportunities}
      />
    </div>
  );
};

export default OpportunitiesSubtab;
