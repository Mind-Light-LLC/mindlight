export const PHIL_REASONING_PRESETS = ['auto', 'quick', 'standard', 'thorough'] as const;

export type PhilReasoningPresetId = (typeof PHIL_REASONING_PRESETS)[number];

export const PHIL_REASONING_PRESET_LABELS: Record<PhilReasoningPresetId, string> = {
  auto: 'Auto',
  quick: 'Quick',
  standard: 'Balanced',
  thorough: 'Thorough',
};

export function normalizePhilReasoningPresetClient(raw: unknown): PhilReasoningPresetId {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return (PHIL_REASONING_PRESETS as readonly string[]).includes(s)
    ? (s as PhilReasoningPresetId)
    : 'auto';
}
