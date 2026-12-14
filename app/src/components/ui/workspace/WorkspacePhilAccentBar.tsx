import React from 'react';

export type WorkspacePhilAccentBarProps = {
  label: string;
  accentColor?: string;
  visible?: boolean;
};

/** Slim Phil hint strip under workspace chrome (domain accent). */
export function WorkspacePhilAccentBar({
  label,
  accentColor = '#8b6c2f',
  visible = true,
}: WorkspacePhilAccentBarProps) {
  if (!visible) return null;
  return (
    <div
      data-testid="workspace-phil-accent"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
        padding: '0.45rem 0.85rem',
        borderRadius: '10px',
        background: `color-mix(in srgb, ${accentColor} 12%, transparent)`,
        border: `1px solid color-mix(in srgb, ${accentColor} 28%, transparent)`,
        fontSize: '0.78rem',
        fontWeight: 700,
        color: accentColor,
      }}
    >
      <span
        aria-hidden
        style={{ width: 6, height: 6, borderRadius: '50%', background: accentColor }}
      />
      {label}
    </div>
  );
}
