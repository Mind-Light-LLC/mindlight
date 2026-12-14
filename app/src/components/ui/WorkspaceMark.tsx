import type { CSSProperties } from 'react';
import {
  customWorkspaceRailVars,
  workspaceColorById,
  workspaceIconById,
} from '@lib/workspaceVisualIdentity';
import styles from './storePrimitives.module.css';

export type WorkspaceMarkSize = 24 | 28 | 36 | 44 | 48;

export interface WorkspaceMarkProps {
  iconId: string | null | undefined;
  colorId: string | null | undefined;
  size: WorkspaceMarkSize;
  title?: string;
  className?: string;
}

const ICON_PX: Readonly<Record<WorkspaceMarkSize, number>> = {
  24: 13,
  28: 15,
  36: 18,
  44: 20,
  48: 22,
};

const SIZE_CLASS: Readonly<Record<WorkspaceMarkSize, string>> = {
  24: styles.mark24,
  28: styles.mark28,
  36: styles.mark36,
  44: styles.mark44,
  48: styles.mark48,
};

/**
 * Rounded workspace badge tile using morning palette tokens from workspaceVisualIdentity.
 * Shared by the Store pane and Settings > Workspace Store.
 */
export function WorkspaceMark({ iconId, colorId, size, title, className }: WorkspaceMarkProps) {
  const { Icon } = workspaceIconById(iconId);
  const color = workspaceColorById(colorId);
  const vars: CSSProperties = {
    ...customWorkspaceRailVars(color.id, false),
    '--sp-deep': color.deepHex,
  } as CSSProperties;

  return (
    <span
      className={
        className
          ? `${styles.mark} ${SIZE_CLASS[size]} ${className}`
          : `${styles.mark} ${SIZE_CLASS[size]}`
      }
      style={vars}
      title={title}
      aria-hidden={title ? undefined : true}
      data-size={size}
      data-color={color.id}
    >
      <Icon size={ICON_PX[size]} aria-hidden="true" />
    </span>
  );
}
