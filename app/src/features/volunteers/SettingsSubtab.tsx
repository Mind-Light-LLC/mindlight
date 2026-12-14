import React, { useState } from 'react';
import { Settings, Bell, User, DollarSign, Save, AlertCircle } from 'lucide-react';

import { FONT } from './settings-subtab/constants';
import Toggle from './settings-subtab/Toggle';
import SettingsSection from './settings-subtab/SettingsSection';
import CustomFieldsSection from './settings-subtab/CustomFieldsSection';

interface SettingsSubtabProps {
  nonprofit?: { id?: string } | null;
}

const SettingsSubtab = ({ nonprofit: _nonprofit }: SettingsSubtabProps) => {
  const [autoApprove, setAutoApprove] = useState(false);
  const [requireWaiver, setRequireWaiver] = useState(true);
  const [bgCheck, setBgCheck] = useState(false);

  const [emailReminders, setEmailReminders] = useState(true);
  const [thankYou, setThankYou] = useState(true);
  const [weeklySummary, setWeeklySummary] = useState(false);
  const [smsReminders, setSmsReminders] = useState(false);

  const [hourlyRate, setHourlyRate] = useState('31.80');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', fontFamily: FONT }}>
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
          <Settings size={20} color="var(--ml-accent-volunteers, #7c3aed)" />
          Volunteer Settings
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
          Configure your volunteer program preferences, automations, and custom fields.
        </p>
      </div>

      {/* General Settings */}
      <SettingsSection icon={User} title="General">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          {/* Program Name */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '0.75rem 0',
              borderBottom: '1px solid rgba(0,0,0,0.04)',
            }}
          >
            <span
              style={{
                fontSize: '0.85rem',
                color: 'var(--ml-color-text-primary, #1a1a1a)',
                fontFamily: FONT,
                fontWeight: '500',
              }}
            >
              Program Name
            </span>
            <input
              type="text"
              defaultValue=""
              placeholder="Enter Program Name"
              style={{
                padding: '0.45rem 0.75rem',
                border: '1px solid rgba(0,0,0,0.1)',
                borderRadius: '8px',
                fontSize: '0.85rem',
                fontFamily: FONT,
                width: '240px',
                outline: 'none',
                fontWeight: '600',
                transition: 'border-color 0.2s ease',
              }}
              onFocus={(e) => {
                e.currentTarget.style.borderColor = 'rgba(124,58,237,0.5)';
              }}
              onBlur={(e) => {
                e.currentTarget.style.borderColor = 'rgba(0,0,0,0.1)';
              }}
            />
          </div>
          <Toggle
            label="Auto-approve volunteer applications"
            on={autoApprove}
            onToggle={() => setAutoApprove(!autoApprove)}
          />
          <Toggle
            label="Require waiver before first shift"
            on={requireWaiver}
            onToggle={() => setRequireWaiver(!requireWaiver)}
          />
          <Toggle
            label="Require background check"
            on={bgCheck}
            onToggle={() => setBgCheck(!bgCheck)}
          />
        </div>
      </SettingsSection>

      {/* Notification Settings */}
      <SettingsSection icon={Bell} title="Notifications">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          <Toggle
            label="Email reminders 24h before shifts"
            on={emailReminders}
            onToggle={() => setEmailReminders(!emailReminders)}
          />
          <Toggle
            label="Thank-you email after shift completion"
            on={thankYou}
            onToggle={() => setThankYou(!thankYou)}
          />
          <Toggle
            label="Weekly volunteer summary email"
            on={weeklySummary}
            onToggle={() => setWeeklySummary(!weeklySummary)}
          />
          <Toggle
            label="SMS shift reminders"
            on={smsReminders}
            onToggle={() => setSmsReminders(!smsReminders)}
          />
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginTop: '1rem',
            padding: '0.75rem',
            background: 'rgba(124,58,237,0.05)',
            borderRadius: '10px',
            border: '1px solid rgba(124,58,237,0.1)',
          }}
        >
          <AlertCircle size={14} color="var(--ml-accent-volunteers, #7c3aed)" />
          <span
            style={{
              fontSize: '0.75rem',
              color: '#888',
              fontFamily: FONT,
            }}
          >
            SMS reminders require a verified phone number from each volunteer.
          </span>
        </div>
      </SettingsSection>

      {/* Custom Fields */}
      <CustomFieldsSection />

      {/* Hour Valuation */}
      <SettingsSection icon={DollarSign} title="Hour Valuation">
        <p
          style={{
            margin: 0,
            marginBottom: '1rem',
            fontSize: '0.8rem',
            color: 'var(--ml-color-text-muted, #666)',
            fontFamily: FONT,
            lineHeight: '1.5',
          }}
        >
          Set the hourly rate used to calculate Total Economic Impact on the Overview dashboard.
        </p>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: 'rgba(0,0,0,0.02)',
              border: '1px solid rgba(0,0,0,0.08)',
              borderRadius: '10px',
              padding: '0.5rem 0.75rem',
            }}
          >
            <span
              style={{
                fontSize: '1rem',
                fontWeight: '700',
                color: 'var(--ml-color-text-primary, #1a1a1a)',
                fontFamily: FONT,
              }}
            >
              $
            </span>
            <input
              type="number"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              step="0.01"
              style={{
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: '1rem',
                fontWeight: '700',
                fontFamily: FONT,
                width: '80px',
                color: 'var(--ml-color-text-primary, #1a1a1a)',
              }}
            />
            <span style={{ fontSize: '0.8rem', color: '#888', fontFamily: FONT }}>/hour</span>
          </div>
          <span
            style={{
              fontSize: '0.75rem',
              color: '#888',
              fontFamily: FONT,
              fontStyle: 'italic',
            }}
          >
            Independent Sector recommends $31.80/hr (2024)
          </span>
        </div>
      </SettingsSection>

      {/* Save Button */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          style={{
            padding: '0.7rem 2rem',
            background: 'var(--ml-accent-volunteers, #7c3aed)',
            color: '#fff',
            border: 'none',
            borderRadius: '12px',
            fontSize: '0.85rem',
            fontWeight: '800',
            cursor: 'pointer',
            fontFamily: FONT,
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            boxShadow: '0 4px 12px rgba(124,58,237,0.25)',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'var(--ml-accent-volunteers, #7c3aed)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'var(--ml-accent-volunteers, #7c3aed)';
          }}
        >
          <Save size={16} />
          Save Settings
        </button>
      </div>
    </div>
  );
};

export default SettingsSubtab;
