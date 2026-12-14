import React from 'react';
import { SettingToggle } from './SettingToggle';
import { SettingRadioGroup } from './SettingRadioGroup';
import { AuditTrailCallout } from './AuditTrailCallout';
import { CalibrationSaveBar } from './CalibrationSaveBar';
import { SettingsSection } from '../../shell';

/**
 * UI shape of the panel controls, mapped to the per-PERSON row in
 * `phil_user_settings`. The localStorage copy is a synchronous cache the chat
 * send reads when composing a turn; the row is the source.
 */
export type PhilUiSettings = {
  tone: string;
  writingStyle: string;
  automation: string;
  proactive: boolean;
  verbose: boolean;
  grantDiscovery: boolean;
  auditLogs: boolean;
  shortTermMemory: boolean;
  longTermDistillation: boolean;
};

export type CalibrationPanelProps = {
  settings: PhilUiSettings;
  setSettings: React.Dispatch<React.SetStateAction<PhilUiSettings>>;
  isSaving: boolean;
  saveSuccess: boolean;
  onSave: () => void;
  /** Set when the viewer may open the org-wide audit ledger tab. */
  onViewLedger?: () => void;
};

const TONE_OPTIONS = [
  {
    id: 'professional',
    label: 'Institutional / Formal',
    description: 'Objective, authoritative, and data-driven. Best for complex grant proposals.',
  },
  {
    id: 'conversational',
    label: 'Conversational / Warm',
    description: 'Approachable and narrative-heavy. Best for donor outreach and stories.',
  },
  {
    id: 'clinical',
    label: 'Scientific / Clinical',
    description: 'Focuses on rigid metrics and impact methodology. Best for clinical reports.',
  },
  {
    id: 'urgent',
    label: 'Compelling / Urgent',
    description: 'Action-oriented and high-impact. Best for emergency fund appeals.',
  },
];

/**
 * Three options, because there are three real levels.
 *
 * This was four, and two of them described things that do not happen.
 * "Autonomy (BETA): Phil performs status updates and minor data cleaning
 * autonomously" promised unattended writes this control never performed.
 * "Deep Research: prioritizes deep-sector analysis over writing speed"
 * promised a different research posture and mapped to the SAME proactivity
 * level as Autonomy, so the two options were indistinguishable in effect
 * while making different promises.
 *
 * These now map one-to-one onto the `proactivity` values the edge builds a
 * directive from, so what the label says is what the system does. The names
 * describe how much Phil VOLUNTEERS, which is the thing this control actually
 * governs. What Phil may write without approval is a separate workspace
 * setting under Settings, Team.
 */
const AUTOMATION_OPTIONS = [
  {
    id: 'manual',
    label: 'Only when asked',
    description: 'Phil answers the question and stops. No suggestions, no next steps.',
  },
  {
    id: 'assisted',
    label: 'Suggests next steps',
    description: 'Phil answers, and may name an obvious next step. (Recommended)',
  },
  {
    id: 'autonomous',
    label: 'Speaks up',
    description:
      'Phil may also raise something relevant you did not ask about, when the data supports it. Whether Phil may write without approval is set under Settings, Team.',
  },
];

const sectionBody: React.CSSProperties = { padding: '1.35rem 1.5rem' };

const toggleGrid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: '1rem',
};

/**
 * The Configuration tab, as a stack of Settings sections on the workspace
 * canvas.
 *
 * This was one flat run of controls inside a single card, fronted by an 80px
 * gold brain tile and a heading ("Agentic Intelligence Calibration") that said
 * the same thing as the panel title directly above it. Each group hung off a
 * 220px uppercase label in a left column, a layout no other settings panel
 * uses. Every group is now a `SettingsSection`, so its label IS the section
 * title, the canvas shows between groups, and the controls line up with Team,
 * Security and Billing.
 */
export const CalibrationPanel = ({
  settings,
  setSettings,
  isSaving,
  saveSuccess,
  onSave,
  onViewLedger,
}: CalibrationPanelProps) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
    <SettingsSection
      title="Primary interaction tone"
      description="How Phil writes. Affects grant drafting, proposal tone, and donor communication."
    >
      <div style={sectionBody}>
        <SettingRadioGroup
          label="Primary interaction tone"
          value={settings.tone}
          onChange={(val) => setSettings((prev) => ({ ...prev, tone: val }))}
          options={TONE_OPTIONS}
        />
      </div>
    </SettingsSection>

    <SettingsSection
      title="Automation level"
      description="How much Phil volunteers in conversation. The write leash lives under Settings, Team."
    >
      <div style={sectionBody}>
        <SettingRadioGroup
          label="Automation level"
          value={settings.automation}
          onChange={(val) => setSettings((prev) => ({ ...prev, automation: val }))}
          options={AUTOMATION_OPTIONS}
        />
      </div>
    </SettingsSection>

    <SettingsSection
      title="Agent capabilities"
      description="What Phil is allowed to do in the background."
    >
      <div style={sectionBody}>
        <div style={toggleGrid}>
          <SettingToggle
            label="Proactive communication"
            description="Allow Phil to notify you about impending grant deadlines or data discrepancies."
            checked={settings.proactive}
            onChange={(v) => setSettings((prev) => ({ ...prev, proactive: v }))}
          />
          {/*
            "Anonymous sector analysis" was REMOVED on 2026-08-14, and it is
            worth saying why rather than quietly deleting it.

            It read "Help Phil improve by sharing de-identified grant success
            metrics" and was bound to `settings.verbose`, which is derived from
            `responseLength === 'detailed'`. So it was wrong in both directions
            at once: nothing in the product shares de-identified metrics, and
            toggling it silently changed how LONG Phil's answers are. A control
            that makes a data-sharing promise the system does not keep is the
            worst thing on a settings page, because it is the one claim a
            customer's security review will actually test.

            It is not replaced by a corrected version, because there is nothing
            to correct it to: the sharing does not exist. If it is ever built,
            it gets a real column and a real consent record, not a boolean
            borrowed from the verbosity flag.
          */}
          <SettingToggle
            label="Background grant radar"
            description="Let Phil bring up matching grant opportunities without being asked."
            checked={settings.grantDiscovery}
            onChange={(v) => setSettings((prev) => ({ ...prev, grantDiscovery: v }))}
          />
        </div>
      </div>
    </SettingsSection>

    <SettingsSection
      title="Memory & compliance"
      description="How Phil retains conversation history and maintains organization-wide accountability."
    >
      <div style={{ ...sectionBody, display: 'grid', gap: '1.35rem' }}>
        <div style={toggleGrid}>
          {/*
            The day counts came off these two labels on 2026-08-14. They said
            "14 days" and "30 days" and named a retention policy that is not
            implemented anywhere: nothing in the memory consolidation path reads
            a window of either length. A number in a label is a promise about
            what happens to someone's data, and this one had nothing behind it.

            The switches themselves are real and now reach the runtime, so the
            copy describes what they DO and stops naming a schedule.
          */}
          <SettingToggle
            label="Short-term memory"
            description="Let Phil carry what it learned in this conversation into the next one."
            checked={settings.shortTermMemory}
            onChange={(v) => setSettings((prev) => ({ ...prev, shortTermMemory: v }))}
          />
          <SettingToggle
            label="Long-term distillation"
            description="Let Phil fold durable facts about your organization into its memory over time."
            checked={settings.longTermDistillation}
            onChange={(v) => setSettings((prev) => ({ ...prev, longTermDistillation: v }))}
          />
        </div>
        <AuditTrailCallout onViewLedger={onViewLedger} />
      </div>
    </SettingsSection>

    <CalibrationSaveBar isSaving={isSaving} saveSuccess={saveSuccess} onSave={onSave} />
  </div>
);
