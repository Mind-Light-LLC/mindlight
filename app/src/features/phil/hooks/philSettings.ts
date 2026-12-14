import { DEFAULT_PHIL_MODEL_ID, getPhilModelById } from '../runtime/philModels';
import {
  normalizePhilReasoningPresetClient,
  type PhilReasoningPresetId,
} from '../runtime/philReasoningPreset';

export const SETTINGS_KEY = 'phil_settings';

export const DEFAULT_PHIL_SETTINGS = {
  modelId: DEFAULT_PHIL_MODEL_ID,
  reasoningPreset: 'auto' as PhilReasoningPresetId,
  modelProvider: 'google',
  responseLength: 'concise',
  /**
   * The three keys the Settings > Phil AI panel actually governs, alongside
   * `responseLength`. They were absent from this object, which meant
   * `getSettings()` never returned them and the panel's own reader fell back to
   * a default on every load: a person could set a tone, save it, reopen the
   * panel and be told they had not. Defaults match the column defaults in
   * `phil_user_settings` and the empty-directive branches in the edge loop.
   */
  tone: 'professional',
  grantDiscovery: true,
  shortTermMemory: true,
  temperature: 0.45,
  proactivity: 'moderate',
  toneMirroring: true,
  useMarkdown: true,
  longTermMemory: true,
  autoConsolidate: true,
  consolidateThreshold: 8,
  dataHonesty: true,
  auditEnabled: true,
  researchMode: 'official_first',
  citationStrictness: 'compact',
  stalenessToleranceHours: 168,
  autoEscalateResearch: true,
};

export const getSettings = () => {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_PHIL_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    /* ignore corrupt data */
  }
  return { ...DEFAULT_PHIL_SETTINGS };
};

export const savePhilSettings = (settings: Record<string, unknown>) => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  window.dispatchEvent(new CustomEvent('phil-settings-changed', { detail: settings }));
};

export const updatePhilSettings = (patch: Record<string, unknown>) => {
  const next = { ...getSettings(), ...patch };
  savePhilSettings(next);
  return next;
};

export const buildPhilSettings = () => {
  const settings = getSettings();
  const model = getPhilModelById(String(settings.modelId || DEFAULT_PHIL_MODEL_ID));
  const reasoningPreset = normalizePhilReasoningPresetClient(settings.reasoningPreset);

  return {
    temperature: settings.temperature ?? 0.45,
    responseLength: settings.responseLength || 'concise',
    // Forwarded to the edge on every turn and turned into a real system-prompt
    // directive there. `proactivityLevel` rather than the older `proactivity`
    // key, which the automation control overloaded with a different meaning.
    tone: settings.tone || 'professional',
    grantDiscovery: settings.grantDiscovery !== false,
    shortTermMemory: settings.shortTermMemory !== false,
    // ONE proactivity key, not two. It already holds exactly the three values
    // the edge directive keys on; the panel's "automation" control writes it
    // through `proactivityFromUi`.
    proactivity: settings.proactivity || 'moderate',
    toneMirroring: settings.toneMirroring !== false,
    useMarkdown: settings.useMarkdown !== false,
    auditEnabled: settings.auditEnabled !== false,
    researchMode: settings.researchMode || 'official_first',
    citationStrictness: settings.citationStrictness || 'compact',
    stalenessToleranceHours: settings.stalenessToleranceHours ?? 168,
    autoEscalateResearch: settings.autoEscalateResearch !== false,
    dataHonesty: true,
    reasoningPreset,
    provider: model.provider,
    model: model.id,
    modelId: model.id,
    modelConfig: {
      provider: model.provider,
      model: model.id,
      label: model.label,
    },
  };
};
