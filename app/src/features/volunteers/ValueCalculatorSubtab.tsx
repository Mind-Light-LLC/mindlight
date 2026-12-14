import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calculator,
  DollarSign,
  TrendingUp,
  MapPin,
  ChevronRight,
  Info,
  Check,
  Loader2,
  Save,
} from 'lucide-react';
import api from '@api/client';
import { volunteerValueSettingsApi } from '@api';
import { useToast } from '@components/ui/Toast';

import { FONT, STATE_RATES, NATIONAL_RATE } from './value-calculator-subtab/constants';
import { MethodCard } from './value-calculator-subtab/MethodCard';
import { StateRatePicker, CustomRatePicker } from './value-calculator-subtab/RatePicker';
import { ImpactDashboard } from './value-calculator-subtab/ImpactDashboard';

/** The refusal receipt carries the server's own reason when it gives one. */
const describeSaveRefusal = (error: unknown): string => {
  const reason = (error as { message?: unknown } | null)?.message;
  return typeof reason === 'string' && reason.trim()
    ? `Could not save rate settings: ${reason.trim()}`
    : 'Could not save rate settings. Nothing was changed.';
};

// ── Main Component ──────────────────────────────────────────────────────
const ValueCalculatorSubtab = ({ nonprofit }) => {
  const nonprofitId = nonprofit?.id;
  const [method, setMethod] = useState('national');
  const [stateCode, setStateCode] = useState(nonprofit?.state || 'CA');
  const [customRate, setCustomRate] = useState('31.80');
  const [totalHours, setTotalHours] = useState(0);
  const [totalVolunteers, setTotalVolunteers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [roleRates, setRoleRates] = useState({});
  // The receipt door (DASHBOARD_CONTRACT C4): the save below acknowledges
  // through it on success and on failure.
  const toast = useToast();

  // Fetch existing settings + volunteer data
  useEffect(() => {
    if (!nonprofitId) return;
    const fetchData = async () => {
      setLoading(true);
      try {
        const [settingsRes, volunteersRes, hoursRes] = await Promise.all([
          volunteerValueSettingsApi.get(nonprofitId),
          api.supabase
            .from('volunteer_people')
            .select('id, total_hours, role', { count: 'exact' })
            .eq('nonprofit_id', nonprofitId),
          api.supabase.from('volunteer_hours').select('hours').eq('nonprofit_id', nonprofitId),
        ]);

        if (settingsRes.data) {
          setMethod(settingsRes.data.calculation_method || 'national');
          setStateCode(settingsRes.data.state_code || 'CA');
          setCustomRate(String(settingsRes.data.custom_rate || '31.80'));
          setRoleRates(settingsRes.data.role_rates || {});
        }

        // Calculate total hours from volunteer_people + volunteer_hours
        const peopleTotalHours = (volunteersRes.data || []).reduce(
          (sum, v) => sum + (v.total_hours || 0),
          0,
        );
        const loggedHours = (hoursRes.data || []).reduce((sum, h) => sum + (h.hours || 0), 0);
        setTotalHours(peopleTotalHours + loggedHours);
        setTotalVolunteers(volunteersRes.count || 0);
      } catch (err) {
        console.error('[ValueCalculator] fetch error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [nonprofitId]);

  // Active rate based on method
  const activeRate = useMemo(() => {
    if (method === 'national') return NATIONAL_RATE;
    if (method === 'state') return STATE_RATES[stateCode]?.rate || NATIONAL_RATE;
    if (method === 'custom') return parseFloat(customRate) || 0;
    return NATIONAL_RATE;
  }, [method, stateCode, customRate]);

  const totalImpact = useMemo(() => totalHours * activeRate, [totalHours, activeRate]);
  const avgPerVolunteer = useMemo(
    () => (totalVolunteers > 0 ? totalImpact / totalVolunteers : 0),
    [totalImpact, totalVolunteers],
  );

  // Save settings
  const handleSave = useCallback(async () => {
    if (!nonprofitId) return;
    setSaving(true);
    try {
      // volunteerValueSettingsApi.save RESOLVES with { error } and never
      // throws. Until 2026-09-03 this awaited the raw upsert without reading
      // its result, so a write RLS refused still flipped the button to
      // "Saved!" while the database kept the old rate. Read `error`, and only
      // mark saved when the row actually landed.
      const { error } = await volunteerValueSettingsApi.save(nonprofitId, {
        calculation_method: method,
        national_rate: NATIONAL_RATE,
        state_rate: STATE_RATES[stateCode]?.rate || null,
        state_code: stateCode,
        custom_rate: parseFloat(customRate) || null,
        role_rates: roleRates,
      });
      if (error) {
        console.error('[ValueCalculator] save error:', error);
        toast.error(describeSaveRefusal(error));
        return;
      }
      toast.success('Rate settings saved.');
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  }, [nonprofitId, method, stateCode, customRate, roleRates, toast]);

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '4rem', color: '#888', fontFamily: FONT }}>
        <Loader2
          size={28}
          color="var(--ml-accent-volunteers, #7c3aed)"
          style={{ animation: 'spin 1s linear infinite' }}
        />
        <div style={{ marginTop: '0.75rem', fontSize: '0.9rem', fontWeight: '600' }}>
          Loading value calculator...
        </div>
        <style>{`.spin { animation: spin 1s linear infinite; } @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', fontFamily: FONT }}>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: '1.15rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            fontFamily: FONT,
            letterSpacing: '-0.01em',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Calculator size={20} color="var(--ml-accent-volunteers, #7c3aed)" />
          Value Per Hour Calculator
        </h3>
        <p
          style={{
            margin: 0,
            marginTop: '0.35rem',
            fontSize: '0.85rem',
            color: 'var(--ml-color-text-muted, #666)',
            fontFamily: FONT,
            lineHeight: '1.5',
          }}
        >
          Calculate the economic value of your volunteers&apos; time using nationally recognized
          methodologies.
        </p>
      </div>

      {/* How it works callout */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(124,58,237,0.06), rgba(124,58,237,0.02))',
          border: '1px solid rgba(124,58,237,0.12)',
          borderRadius: '14px',
          padding: '1.25rem',
          display: 'flex',
          gap: '0.75rem',
          alignItems: 'flex-start',
        }}
      >
        <Info
          size={18}
          color="var(--ml-accent-volunteers, #7c3aed)"
          style={{ flexShrink: 0, marginTop: '2px' }}
        />
        <div>
          <div
            style={{
              fontSize: '0.85rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              marginBottom: '0.3rem',
            }}
          >
            How is volunteer value calculated?
          </div>
          <div
            style={{
              fontSize: '0.8rem',
              color: 'var(--ml-color-text-muted, #555)',
              lineHeight: '1.6',
            }}
          >
            <strong>Independent Sector</strong> publishes an annual estimate of the average dollar
            value of a volunteer hour. The 2024 national rate is{' '}
            <strong>${NATIONAL_RATE}/hr</strong>, with state-specific rates available. Your total
            impact = <strong>Total Volunteer Hours × Rate Per Hour</strong>. This metric is used by
            nonprofits nationwide for grant reporting, board presentations, and IRS Form 990
            compliance.
          </div>
        </div>
      </div>

      {/* Method Selection */}
      <div>
        <div
          style={{
            fontSize: '0.8rem',
            fontWeight: '800',
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
            marginBottom: '1rem',
            fontFamily: FONT,
          }}
        >
          Choose Calculation Method
        </div>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <MethodCard
            title="National Rate"
            subtitle="Independent Sector 2024 national average"
            rate={NATIONAL_RATE}
            isSelected={method === 'national'}
            onClick={() => setMethod('national')}
            icon={TrendingUp}
            color="var(--ml-accent-volunteers, #7c3aed)"
          />
          <MethodCard
            title="State Rate"
            subtitle="Based on your organization's state"
            rate={STATE_RATES[stateCode]?.rate || NATIONAL_RATE}
            isSelected={method === 'state'}
            onClick={() => setMethod('state')}
            icon={MapPin}
            color="#3b82f6"
          />
          <MethodCard
            title="Custom Rate"
            subtitle="Set your own value per hour"
            rate={parseFloat(customRate) || 0}
            isSelected={method === 'custom'}
            onClick={() => setMethod('custom')}
            icon={DollarSign}
            color="var(--ml-color-success, #10b981)"
          />
        </div>
      </div>

      {/* State selector (shown when 'state' method) */}
      {method === 'state' && <StateRatePicker stateCode={stateCode} setStateCode={setStateCode} />}

      {/* Custom rate input (shown when 'custom' method) */}
      {method === 'custom' && (
        <CustomRatePicker customRate={customRate} setCustomRate={setCustomRate} />
      )}

      {/* ── Live Impact Dashboard ─────────────────────────────────── */}
      <ImpactDashboard
        totalHours={totalHours}
        activeRate={activeRate}
        totalImpact={totalImpact}
        totalVolunteers={totalVolunteers}
        avgPerVolunteer={avgPerVolunteer}
        method={method}
        stateCode={stateCode}
      />

      {/* Source Attribution */}
      <div
        style={{
          background: 'var(--ml-glass-surface-bg, #fff)',
          borderRadius: '14px',
          border: '1px solid rgba(0,0,0,0.06)',
          padding: '1.25rem',
          fontFamily: FONT,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.8rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              marginBottom: '0.2rem',
            }}
          >
            📊 Data Source
          </div>
          <div style={{ fontSize: '0.75rem', color: '#888', lineHeight: '1.5' }}>
            Rates based on Independent Sector&apos;s &quot;Value of Volunteer Time&quot; (2024
            edition). This is the industry standard used on IRS Form 990 and by Points of Light.
          </div>
        </div>
        <a
          href="https://independentsector.org/value-of-volunteer-time-2024/"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            padding: '0.5rem 1rem',
            background: 'rgba(0,0,0,0.04)',
            borderRadius: '10px',
            border: '1px solid rgba(0,0,0,0.06)',
            fontSize: '0.75rem',
            fontWeight: '700',
            color: 'var(--ml-accent-volunteers, #7c3aed)',
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            transition: 'all 0.15s ease',
          }}
        >
          View Source <ChevronRight size={14} />
        </a>
      </div>

      {/* Save Button */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
        <button
          onClick={handleSave}
          disabled={saving}
          style={{
            padding: '0.7rem 2rem',
            background: saved
              ? 'var(--ml-color-success, #10b981)'
              : 'var(--ml-accent-volunteers, #7c3aed)',
            color: '#fff',
            border: 'none',
            borderRadius: '12px',
            fontSize: '0.85rem',
            fontWeight: '800',
            cursor: saving ? 'wait' : 'pointer',
            fontFamily: FONT,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            boxShadow: '0 4px 12px rgba(124,58,237,0.25)',
            transition: 'all 0.2s ease',
          }}
        >
          {saving ? (
            <>
              <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> Saving...
            </>
          ) : saved ? (
            <>
              <Check size={16} /> Saved!
            </>
          ) : (
            <>
              <Save size={16} /> Save Rate Settings
            </>
          )}
        </button>
      </div>
    </div>
  );
};

export default ValueCalculatorSubtab;
