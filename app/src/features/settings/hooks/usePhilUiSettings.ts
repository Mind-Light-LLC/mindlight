import { useCallback, useEffect, useState } from 'react';

import type { PhilUiSettings } from '../components/phil-ai/CalibrationPanel';
import { getSettings, updatePhilSettings } from '@features/phil';
import { philUserSettingsApi, type PhilUserSettings } from '@api';
import { useAuth } from '@contexts/AuthContext';

/**
 * Phil's per-PERSON settings, mapped both ways between the controls the
 * Configuration tab shows and the `phil_settings` shape the runtime reads.
 *
 * Lifted out of `PhilAISettings` so that file is only the panel shell. The
 * mapping is the bulk of what used to be there and none of it is about layout.
 */

const DEFAULTS: PhilUiSettings = {
  tone: 'professional',
  writingStyle: 'balanced',
  automation: 'assisted',
  proactive: true,
  verbose: false,
  grantDiscovery: true,
  auditLogs: true,
  shortTermMemory: true,
  longTermDistillation: true,
};

/** Temperature is the stored value; the four tones are bands over it. */
const toneFromStored = (saved: ReturnType<typeof getSettings>): string => {
  if (saved.toneMirroring === false) return 'clinical';
  if (saved.temperature >= 0.7) return 'conversational';
  if (saved.temperature >= 0.5) return 'urgent';
  return 'professional';
};

const TEMPERATURE_BY_TONE: Record<string, number> = {
  conversational: 0.7,
  urgent: 0.5,
  clinical: 0.2,
  professional: 0.35,
};

const automationFromStored = (proactivity: string): string => {
  if (proactivity === 'proactive') return 'autonomous';
  if (proactivity === 'minimal') return 'manual';
  return 'assisted';
};

const proactivityFromUi = (settings: PhilUiSettings): string => {
  // 'experimental' was removed from the control on 2026-08-14: it mapped here
  // to the same level as 'autonomous' while promising a different research
  // posture, so two options were indistinguishable in effect. Still accepted on
  // READ so a stored value from before that change resolves rather than
  // silently becoming 'moderate'.
  if (settings.automation === 'autonomous' || settings.automation === 'experimental') {
    return 'proactive';
  }
  if (settings.automation === 'manual') return 'minimal';
  return settings.proactive ? 'moderate' : 'minimal';
};

const readSettings = (): PhilUiSettings => {
  try {
    const saved = getSettings();
    return {
      tone: toneFromStored(saved),
      writingStyle: saved.responseLength || 'balanced',
      automation: automationFromStored(saved.proactivity),
      proactive: saved.proactivity !== 'minimal',
      verbose: saved.responseLength === 'detailed',
      grantDiscovery: saved.grantDiscovery !== false,
      auditLogs: saved.auditEnabled !== false,
      shortTermMemory: saved.shortTermMemory !== false,
      longTermDistillation: saved.longTermDistillation !== false,
    };
  } catch {
    return DEFAULTS;
  }
};

/**
 * Panel shape -> stored row. The panel carries nine controls over six columns
 * because three of them are DERIVED views of the same underlying value:
 * `verbose` is `writingStyle === 'detailed'`, `proactive` is a coarse form of
 * `automation`, and `auditLogs` is an org-wide governance switch that lives in
 * the Governance panel rather than in a person's row.
 */
function toServer(ui: PhilUiSettings): PhilUserSettings {
  const tone =
    ui.tone === 'conversational' || ui.tone === 'urgent' || ui.tone === 'clinical'
      ? ui.tone
      : 'professional';
  const responseLength =
    ui.writingStyle === 'concise' || ui.writingStyle === 'detailed' ? ui.writingStyle : 'balanced';
  const proactivityRaw = proactivityFromUi(ui);
  const proactivity =
    proactivityRaw === 'minimal' || proactivityRaw === 'proactive' ? proactivityRaw : 'moderate';
  return {
    tone,
    responseLength,
    proactivity,
    grantDiscovery: ui.grantDiscovery,
    shortTermMemory: ui.shortTermMemory,
    longTermMemory: ui.longTermDistillation,
  };
}

/** Stored row -> panel shape, for the mount-time hydrate. */
function fromServer(row: PhilUserSettings, current: PhilUiSettings): PhilUiSettings {
  return {
    ...current,
    tone: row.tone,
    writingStyle: row.responseLength,
    automation:
      row.proactivity === 'proactive'
        ? 'autonomous'
        : row.proactivity === 'minimal'
          ? 'manual'
          : 'assisted',
    proactive: row.proactivity !== 'minimal',
    verbose: row.responseLength === 'detailed',
    grantDiscovery: row.grantDiscovery,
    shortTermMemory: row.shortTermMemory,
    longTermDistillation: row.longTermMemory,
  };
}

export type UsePhilUiSettings = {
  settings: PhilUiSettings;
  setSettings: React.Dispatch<React.SetStateAction<PhilUiSettings>>;
  isSaving: boolean;
  saveSuccess: boolean;
  save: () => void;
};

export const usePhilUiSettings = (): UsePhilUiSettings => {
  // Seeded from the local mirror so the panel paints immediately, then
  // reconciled against the server row, which is the source of truth.
  const [settings, setSettings] = useState<PhilUiSettings>(readSettings);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const { user } = useAuth() as { user?: { id?: string } | null };
  const profileId = typeof user?.id === 'string' ? user.id : null;

  useEffect(() => {
    let cancelled = false;
    // Guarded INSIDE rather than with an early return, so this effect has one
    // exit and always hands back its cleanup. An early `return;` here returns
    // undefined on the signed-out path and a disposer on the other, which is
    // the shape `consistent-return` flags and the shape that drops a cleanup
    // the moment someone adds a subscription above the guard.
    void (async () => {
      if (!profileId) return;
      const { data, error } = await philUserSettingsApi.get();
      // A failed read must NOT overwrite what is on screen with defaults: that
      // would silently reset how Phil talks to someone because a request timed
      // out. Leaving the local mirror in place is the honest degradation.
      if (cancelled || error || !data) return;
      setSettings((current) => {
        const next = fromServer(data, current);
        // Keep the synchronous mirror in step, since `buildPhilSettings` reads
        // it when composing a turn and cannot await this.
        updatePhilSettings({
          tone: next.tone,
          responseLength: next.writingStyle,
          proactivity: proactivityFromUi(next),
          grantDiscovery: next.grantDiscovery,
          shortTermMemory: next.shortTermMemory,
          longTermDistillation: next.longTermDistillation,
        });
        return next;
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const save = useCallback(() => {
    setIsSaving(true);

    // The local mirror stays, because it is what `buildPhilSettings` reads
    // synchronously when composing a turn: a chat send cannot wait on a round
    // trip. The server row is the SOURCE, the mirror is a cache seeded from it
    // on mount.
    updatePhilSettings({
      temperature: TEMPERATURE_BY_TONE[settings.tone] ?? TEMPERATURE_BY_TONE.professional,
      responseLength: settings.writingStyle,
      proactivity: proactivityFromUi(settings),
      // The tone the EDGE keys its directive on. Distinct from `toneMirroring`,
      // which is a much older boolean about echoing the user's register.
      tone: settings.tone,
      toneMirroring: settings.tone !== 'clinical',
      useMarkdown: true,
      auditEnabled: settings.auditLogs,
      grantDiscovery: settings.grantDiscovery,
      shortTermMemory: settings.shortTermMemory,
      longTermDistillation: settings.longTermDistillation,
    });

    // Then the durable row, so these follow the person to another browser and
    // are readable server-side. Fail-soft: the turn-shaping mirror above is
    // already written, so a failed round trip costs persistence, never the
    // setting taking effect in this session.
    const persist = async () => {
      if (!profileId) return;
      const { error } = await philUserSettingsApi.save(profileId, toServer(settings));
      if (error) console.error('[PhilSettings] Could not save to the server:', error);
    };
    void persist().finally(() => {
      setIsSaving(false);
      setSaveSuccess(true);
      window.setTimeout(() => setSaveSuccess(false), 2500);
    });
  }, [settings, profileId]);

  return { settings, setSettings, isSaving, saveSuccess, save };
};
