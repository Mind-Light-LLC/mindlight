import React, { useState, useEffect, useMemo, useCallback } from 'react';
import api from '@api/client';
import { volunteerValueSettingsApi } from '@api';
import { OpportunityCreateSheet } from './blueprint/OpportunityCreateSheet';
import { FONT } from './overview-subtab/constants';
import StatCard from './overview-subtab/StatCard';
import OpportunitiesTable from './overview-subtab/OpportunitiesTable';

interface OverviewSubtabProps {
  nonprofit?: { id?: string } | null;
  volunteers?: unknown[];
}

const DEFAULT_RATE = 33.49;

const CARD_STYLE: React.CSSProperties = {
  borderRadius: '22px',
  padding: '20px 24px 22px',
  background: 'var(--ml-color-surface-card)',
  border: '1px solid rgba(146, 112, 44, 0.18)',
  boxShadow: '0 14px 40px rgba(97, 74, 32, 0.08)',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
};

const KICKER_STYLE: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '0.12em',
  color: 'var(--ml-color-text-muted)',
};

const ROW_BOX_STYLE: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  padding: '10px 12px',
  borderRadius: '12px',
  background: 'rgba(146, 112, 44, 0.05)',
};

const OverviewSubtab = ({ nonprofit }: OverviewSubtabProps) => {
  const nonprofitId = nonprofit?.id;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState({
    activeCount: 0,
    totalCount: 0,
    events: 0,
    hours: 0,
    impact: 0,
    rate: DEFAULT_RATE,
  });
  const [opportunities, setOpportunities] = useState([]);
  const [createModal, setCreateModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchAll = useCallback(async () => {
    if (!nonprofitId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [volunteersRes, hoursRes, settingsRes, oppsRes] = await Promise.all([
        api.supabase
          .from('volunteer_people')
          .select('status, total_hours, total_events')
          .eq('nonprofit_id', nonprofitId),
        api.supabase.from('volunteer_hours').select('hours').eq('nonprofit_id', nonprofitId),
        volunteerValueSettingsApi.get(nonprofitId),
        api.supabase
          .from('volunteer_opportunities')
          .select('*')
          .eq('nonprofit_id', nonprofitId)
          .eq('status', 'active')
          .order('start_date', { ascending: true })
          .limit(10),
      ]);

      const peopleRows = volunteersRes.data || [];
      const totalCount = peopleRows.length;
      const activeCount = peopleRows.filter((v) => !v.status || v.status === 'active').length;
      const peopleTotalHours = peopleRows.reduce((s, v) => s + (v.total_hours || 0), 0);
      const loggedHours = (hoursRes.data || []).reduce((s, h) => s + (h.hours || 0), 0);
      const totalHours = peopleTotalHours + loggedHours;
      const totalEvents = peopleRows.reduce((s, v) => s + (v.total_events || 0), 0);

      const settings = settingsRes.data;
      let rate = DEFAULT_RATE;
      if (settings) {
        if (settings.calculation_method === 'state' && settings.state_rate)
          rate = Number(settings.state_rate);
        else if (settings.calculation_method === 'custom' && settings.custom_rate)
          rate = Number(settings.custom_rate);
        else if (settings.national_rate) rate = Number(settings.national_rate);
      }

      setStats({
        activeCount,
        totalCount,
        events: totalEvents,
        hours: totalHours,
        impact: totalHours * rate,
        rate,
      });
      setOpportunities(oppsRes.data || []);
    } catch (err) {
      console.error('[Overview] fetch error:', err);
      setError('Could not load volunteer overview.');
    } finally {
      setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const filteredOpps = useMemo(() => {
    if (!searchQuery) return opportunities;
    const q = searchQuery.toLowerCase();
    return opportunities.filter(
      (o) =>
        (o.title || '').toLowerCase().includes(q) || (o.location || '').toLowerCase().includes(q),
    );
  }, [opportunities, searchQuery]);

  const inactiveCount = Math.max(0, stats.totalCount - stats.activeCount);
  const currentMonth = new Date().toLocaleDateString('en-US', { month: 'long' });
  const openShiftOpps = opportunities
    .filter((o) => (o.volunteers_needed || 0) > (o.volunteers_filled || 0))
    .slice(0, 2);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', fontFamily: FONT }}>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      {error && (
        <div role="alert" style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
          {error}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '18px',
          minHeight: 0,
        }}
      >
        <section aria-label="Volunteers" style={CARD_STYLE}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={KICKER_STYLE}>VOLUNTEERS · THIS MONTH</div>
            <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
              {currentMonth}
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '14px',
            }}
          >
            <StatCard
              title="ACTIVE"
              value={stats.totalCount > 0 ? `${stats.activeCount} of ${stats.totalCount}` : '0'}
              subtitle={
                stats.totalCount === 0
                  ? 'No volunteers yet'
                  : inactiveCount > 0
                    ? `${inactiveCount} inactive`
                    : 'All active'
              }
              loading={loading}
            />
            <StatCard
              title="HOURS"
              value={stats.hours.toLocaleString()}
              subtitle={
                opportunities.length > 0
                  ? `across ${opportunities.length} active opportunities`
                  : `${stats.events} serving dates`
              }
              loading={loading}
            />
            <StatCard
              title="VALUE"
              value={`$${Math.round(stats.impact).toLocaleString()}`}
              subtitle={`${stats.hours.toLocaleString()} hours at $${stats.rate.toFixed(2)}, the published rate`}
              loading={loading}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {openShiftOpps.length > 0 ? (
              openShiftOpps.map((opp) => {
                const filled = opp.volunteers_filled || 0;
                const needed = opp.volunteers_needed || 0;
                const remaining = Math.max(0, needed - filled);
                return (
                  <div key={opp.id} style={ROW_BOX_STYLE}>
                    <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: 600,
                          color: 'var(--ml-color-text-primary)',
                        }}
                      >
                        {opp.title} needs {remaining} more
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
                        {filled} of {needed} shifts filled.
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div style={ROW_BOX_STYLE}>
                <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: 'var(--ml-color-text-primary)',
                    }}
                  >
                    No open shift gaps right now
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
                    Post an opportunity below to track filled shifts against what you need.
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        <section aria-label="Value" style={CARD_STYLE}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <div style={KICKER_STYLE}>VALUE, NOT A CALCULATOR TAB</div>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--ml-color-text-primary)', lineHeight: 1.5 }}>
            The value line above is the Value Calculator. It reads the hours volunteers log and
            multiplies by the published rate; change the rate in{' '}
            <a
              href="/dashboard?tab=settings:giving"
              style={{ color: 'var(--ml-color-text-muted)', fontWeight: 600 }}
            >
              Settings, Giving
            </a>
            . Grant answers and board packs cite it.
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              padding: '14px 16px',
              borderRadius: '14px',
              background: 'rgba(146, 112, 44, 0.05)',
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '34px',
                height: '34px',
                flex: '0 0 34px',
                borderRadius: '9999px',
                background: 'var(--ml-accent-volunteers, #7c3aed)',
              }}
            />
            <div style={{ flex: '1 1 auto', minWidth: 0 }}>
              <div
                style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ml-color-text-primary)' }}
              >
                In-kind match for grant applications
              </div>
              <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
                No grant application cites this total yet. When Phil places volunteer value into an
                application, it is cited from the rate above.
              </div>
            </div>
          </div>
        </section>
      </div>

      <OpportunitiesTable
        loading={loading}
        filteredOpps={filteredOpps}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onCreate={() => setCreateModal(true)}
      />

      <OpportunityCreateSheet
        isOpen={createModal}
        onClose={() => setCreateModal(false)}
        nonprofitId={nonprofitId}
        opportunities={opportunities}
        onCreated={fetchAll}
      />
    </div>
  );
};

export default OverviewSubtab;
