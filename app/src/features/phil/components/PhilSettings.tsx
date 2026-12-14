import { brand } from '@styles/palette';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import React, { useEffect, useState } from 'react';
import {
  Database,
  MessageSquare,
  RefreshCw,
  Settings2,
  Shield,
  Thermometer,
  Zap,
} from 'lucide-react';
import Modal from '@components/ui/Modal';
import { DEFAULT_PHIL_SETTINGS, getSettings, savePhilSettings } from '../hooks/philSettings';
import { dispatchDashboardSettingsNavigation } from '../runtime/philUiActionBus';
import {
  SectionHeader,
  SegmentPicker,
  SettingRow,
  SettingsSlider,
  Toggle,
} from './PhilSettingsControls';
import { PhilSettingsIntegrations } from './PhilSettingsIntegrations';
import { PhilSettingsReasoningSection } from './PhilSettingsReasoningSection';

const PhilSettings = ({ nonprofit, onClose, activeConversationId = null }) => {
  const [settings, setSettings] = useState(getSettings);

  useEffect(() => {
    const onRemoteChange = () => setSettings(getSettings());
    window.addEventListener('phil-settings-changed', onRemoteChange);
    return () => window.removeEventListener('phil-settings-changed', onRemoteChange);
  }, []);

  const update = (key, value) => {
    setSettings((previous) => {
      const next = { ...previous, [key]: value };
      savePhilSettings(next);
      return next;
    });
  };

  const resetDefaults = () => {
    const next = { ...DEFAULT_PHIL_SETTINGS };
    setSettings(next);
    savePhilSettings(next);
  };

  return (
    <Modal isOpen onClose={onClose} size="md">
      <Modal.Header
        icon={Settings2}
        title="Tune the chat workspace"
        subtitle={nonprofit?.name ? `Applied to ${nonprofit.name}` : 'Saved to this browser'}
        onClose={onClose}
      />

      <Modal.Body>
        <div style={{ fontFamily: '"Manrope", sans-serif' }}>
          <SectionHeader>Response Style</SectionHeader>
          <SettingRow
            icon={MessageSquare}
            label="Response Length"
            description="How detailed Phil should be"
          >
            <SegmentPicker
              options={[
                { value: 'concise', label: 'Concise' },
                { value: 'balanced', label: 'Balanced' },
                { value: 'detailed', label: 'Detailed' },
              ]}
              value={settings.responseLength}
              onChange={(value) => update('responseLength', value)}
            />
          </SettingRow>
          <SettingRow
            icon={Thermometer}
            label="Creativity"
            description="Lower stays tighter. Higher explores more."
          >
            <div style={{ width: '150px' }}>
              <SettingsSlider
                max={1}
                min={0.1}
                onChange={(value) => update('temperature', value)}
                step={0.05}
                value={settings.temperature}
              />
            </div>
          </SettingRow>
          <SettingRow
            icon={Zap}
            label="Proactivity"
            description="How strongly Phil pushes next steps"
          >
            <SegmentPicker
              options={[
                { value: 'minimal', label: 'Minimal' },
                { value: 'moderate', label: 'Moderate' },
                { value: 'proactive', label: 'Proactive' },
              ]}
              value={settings.proactivity}
              onChange={(value) => update('proactivity', value)}
            />
          </SettingRow>

          <PhilSettingsReasoningSection
            reasoningPreset={settings.reasoningPreset ?? 'auto'}
            onChange={(value) => update('reasoningPreset', value)}
          />

          <SectionHeader>Memory</SectionHeader>
          <SettingRow
            icon={Database}
            label="Long-Term Memory"
            description="Carry context across chats"
          >
            <Toggle
              checked={settings.longTermMemory}
              onChange={(value) => update('longTermMemory', value)}
            />
          </SettingRow>
          <SettingRow
            icon={RefreshCw}
            label="Auto-Consolidate"
            description="Summarize longer threads automatically"
          >
            <Toggle
              checked={settings.autoConsolidate}
              disabled={!settings.longTermMemory}
              onChange={(value) => update('autoConsolidate', value)}
            />
          </SettingRow>
          <SettingRow
            icon={MessageSquare}
            label="Consolidation Threshold"
            description="Messages before a memory save"
          >
            <SegmentPicker
              options={[
                { value: 6, label: '6' },
                { value: 8, label: '8' },
                { value: 12, label: '12' },
                { value: 20, label: '20' },
              ]}
              value={settings.consolidateThreshold}
              onChange={(value) => update('consolidateThreshold', value)}
            />
          </SettingRow>

          <PhilSettingsIntegrations
            nonprofitId={nonprofit?.id}
            activeConversationId={activeConversationId}
          />

          <SectionHeader>Safety</SectionHeader>
          <DataHonestySetting />
          <SettingRow
            icon={Shield}
            label="Audit Pass"
            description="Run the audit loop on tool calls"
          >
            <Toggle
              checked={settings.auditEnabled}
              onChange={(value) => update('auditEnabled', value)}
            />
          </SettingRow>

          <div
            style={{
              marginTop: '1.5rem',
              display: 'flex',
              justifyContent: 'space-between',
              gap: '1rem',
            }}
          >
            <button
              onClick={resetDefaults}
              style={{
                padding: '0.8rem 1rem',
                borderRadius: '14px',
                border: '1px solid rgba(15, 23, 42, 0.08)',
                background: String(neutralGlass().background),
                color: 'var(--ml-color-text-primary, #6B7280)',
                fontSize: '0.78rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Reset defaults
            </button>

            <button
              onClick={onClose}
              style={{
                padding: '0.8rem 1rem',
                borderRadius: '14px',
                border: 'none',
                background: String(accentGlass(brand.gold).background),
                color: 'var(--ml-color-text-primary, #111827)',
                fontSize: '0.78rem',
                fontWeight: 900,
                cursor: 'pointer',
                boxShadow: '0 14px 28px rgba(212, 175, 55, 0.18)',
              }}
            >
              Done
            </button>
          </div>

          <div
            style={{
              marginTop: '1.35rem',
              paddingTop: '1.15rem',
              borderTop: '1px solid rgba(15, 23, 42, 0.08)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                onClose();
                dispatchDashboardSettingsNavigation('security', 'Account & security');
              }}
              style={{
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                fontSize: '0.78rem',
                fontWeight: 700,
                color: 'var(--ml-color-danger-ink, #dc2626)',
                background: 'transparent',
                textAlign: 'left',
              }}
            >
              Delete profile
            </button>
            <p
              style={{
                margin: '0.35rem 0 0',
                fontSize: '0.68rem',
                color: 'var(--ml-color-text-primary, #94a3b8)',
                lineHeight: 1.45,
              }}
            >
              Opens workspace Settings — Security to manage or remove your account.
            </p>
          </div>
        </div>
      </Modal.Body>
    </Modal>
  );
};

export function DataHonestySetting() {
  return (
    <SettingRow
      icon={Shield}
      label="Data Honesty"
      description="Locked on. Phil answers only from this organization's record and says when a fact is not there. This cannot be turned off."
    >
      <span
        role="status"
        aria-label="Data Honesty is locked on"
        style={{
          fontSize: '0.72rem',
          fontWeight: 800,
          letterSpacing: '0.04em',
          textTransform: 'uppercase',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        Locked on
      </span>
    </SettingRow>
  );
}

export default PhilSettings;
