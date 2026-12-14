import React from 'react';
import { useMlSceneMode, type MlSceneMode } from '@hooks/useMlScene';
import { useMessageBubbleTone, type MessageBubbleTone } from '@hooks/useMessageBubbleTone';
import { SettingsGroup, SettingsPanelHeader, SETTINGS_THEME as T } from './shell';

const SCENE_OPTIONS: Array<{ mode: MlSceneMode; label: string; description: string }> = [
  { mode: 'morning', label: 'Morning', description: 'light workspace' },
];

/**
 * How your own messages look in Phil's chat (DR-002/A5, 2026-11-12). Warm is
 * the default; Solid is the ink bubble Phil 3.5 shipped with, kept for anyone
 * who prefers it. The colours live with the bubble itself, so each tone reads
 * right in both scenes and the cards here stay words, like the scene cards.
 */
const BUBBLE_OPTIONS: Array<{ tone: MessageBubbleTone; label: string; description: string }> = [
  { tone: 'warm', label: 'Warm', description: 'a soft gold tint' },
  { tone: 'paper', label: 'Paper', description: 'plain, with a fine edge' },
  { tone: 'solid', label: 'Solid', description: 'a full ink fill, the boldest' },
];

const OPTION_GRID: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: '0.75rem',
  padding: '1rem 0',
};

type OptionCardProps = {
  selected: boolean;
  label: string;
  description: string;
  onSelect: () => void;
};

/** One pressable choice: the same card for the scene and the message tone. */
function OptionCard({ selected, label, description, onSelect }: OptionCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={{
        textAlign: 'left',
        padding: '0.9rem 1rem',
        borderRadius: T.radiusGroup,
        border: `1px solid ${selected ? T.gold : T.borderSubtle}`,
        background: selected ? T.goldSoft : T.card,
        color: T.ink,
        fontFamily: T.font,
        cursor: 'pointer',
      }}
    >
      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: T.ink }}>{label}</div>
      <div style={{ fontSize: '0.76rem', color: T.muted, marginTop: 4 }}>{description}</div>
    </button>
  );
}

export type ViewSettingsPanelProps = {
  onBack?: () => void;
};

/**
 * Settings > Appearance (panel id `scene`, kept so every `settings:scene` link
 * still lands here). It was "View settings" and held only the scene until
 * 2026-11-12, when the message tone joined it under the name people look for.
 */
const ViewSettingsPanel: React.FC<ViewSettingsPanelProps> = () => {
  const [sceneMode, setSceneMode] = useMlSceneMode();
  const [bubbleTone, setBubbleTone] = useMessageBubbleTone();

  return (
    <div style={{ width: '100%', paddingBottom: '2.5rem', fontFamily: T.font }}>
      <SettingsPanelHeader title="Appearance" />

      <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <SettingsGroup title="Scene">
          <div style={OPTION_GRID}>
            {SCENE_OPTIONS.map((option) => (
              <OptionCard
                key={option.mode}
                selected={sceneMode === option.mode}
                label={option.label}
                description={option.description}
                onSelect={() => setSceneMode(option.mode)}
              />
            ))}
          </div>
        </SettingsGroup>

        <SettingsGroup
          title="Your messages in Phil"
          description="How the messages you send Phil look in the chat. Phil's replies do not change."
        >
          <div role="group" aria-label="Message style" style={OPTION_GRID}>
            {BUBBLE_OPTIONS.map((option) => (
              <OptionCard
                key={option.tone}
                selected={bubbleTone === option.tone}
                label={option.label}
                description={option.description}
                onSelect={() => setBubbleTone(option.tone)}
              />
            ))}
          </div>
        </SettingsGroup>
      </div>
    </div>
  );
};

export default ViewSettingsPanel;
