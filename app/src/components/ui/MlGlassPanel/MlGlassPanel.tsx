import React from 'react';

import styles from './MlGlassPanel.module.css';

export type MlGlassPanelVariant = 'panel' | 'pill' | 'banner';

export type MlGlassPanelProps = {
  variant?: MlGlassPanelVariant;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  'data-testid'?: string;
  as?: 'div' | 'section' | 'article';
};

const variantClass: Record<MlGlassPanelVariant, string> = {
  panel: styles.panel,
  pill: styles.pill,
  banner: styles.banner,
};

/** Shared glass surface — discovery tokens + light dashboard skin. */
export function MlGlassPanel({
  variant = 'panel',
  children,
  className,
  style,
  'data-testid': testId = 'ml-glass-panel',
  as: Tag = 'div',
}: MlGlassPanelProps) {
  const merged = [variantClass[variant], className].filter(Boolean).join(' ');
  return (
    <Tag className={merged} style={style} data-testid={testId}>
      {children}
    </Tag>
  );
}
