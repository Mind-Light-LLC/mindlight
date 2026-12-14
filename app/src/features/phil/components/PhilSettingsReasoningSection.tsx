import React from 'react';
import { Brain } from 'lucide-react';
import { SectionHeader, SettingRow, SegmentPicker } from './PhilSettingsControls';
import {
  PHIL_REASONING_PRESETS,
  PHIL_REASONING_PRESET_LABELS,
  type PhilReasoningPresetId,
} from '../runtime/philReasoningPreset';

type PhilSettingsReasoningSectionProps = {
  reasoningPreset: PhilReasoningPresetId;
  onChange: (next: PhilReasoningPresetId) => void;
};

export function PhilSettingsReasoningSection({
  reasoningPreset,
  onChange,
}: PhilSettingsReasoningSectionProps) {
  return (
    <>
      <SectionHeader>Reasoning</SectionHeader>
      <SettingRow
        icon={Brain}
        label="Response depth"
        description="Auto picks fast vs thorough from each message; or pin a mode."
      >
        <SegmentPicker
          options={PHIL_REASONING_PRESETS.map((value) => ({
            value,
            label: PHIL_REASONING_PRESET_LABELS[value],
          }))}
          value={reasoningPreset}
          onChange={(value) => onChange(value as PhilReasoningPresetId)}
        />
      </SettingRow>
    </>
  );
}
