import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import type { PrincipalMembership, StakeholderPrincipal } from '@api';
import { cwVars } from './v8RailHelpers';
import { formatStakeholderRoleTier, getStakeholderHatDescriptor } from './v8StakeholderRailModel';
import styles from './stakeholderHat.module.css';

export interface StakeholderHatSwitcherProps {
  memberships: readonly PrincipalMembership[];
  activeMembership: PrincipalMembership | null;
  activePrincipal: StakeholderPrincipal | null;
  fallbackName: string;
  collapsed?: boolean;
  evening?: boolean;
  onSwitchHat: (membership: PrincipalMembership) => Promise<boolean> | void;
}

export function StakeholderHatSwitcher({
  memberships,
  activeMembership,
  activePrincipal,
  fallbackName,
  collapsed = false,
  evening = false,
  onSwitchHat,
}: StakeholderHatSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && wrapRef.current && !wrapRef.current.contains(target)) {
        setOpen(false);
      }
    };
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  const resolvedActive = activeMembership ?? memberships[0] ?? null;
  const resolvedPrincipal = activePrincipal ?? resolvedActive?.principal ?? null;
  const activeHat = getStakeholderHatDescriptor(resolvedPrincipal?.principalKind);
  const ActiveIcon = activeHat.Icon;
  const displayName = resolvedPrincipal?.displayName?.trim() || fallbackName;

  const handleSelect = async (membership: PrincipalMembership) => {
    if (membership.id === resolvedActive?.id) {
      setOpen(false);
      return;
    }
    setSwitchingId(membership.id);
    try {
      await onSwitchHat(membership);
    } finally {
      setSwitchingId(null);
      setOpen(false);
    }
  };

  const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = Array.from(
      wrapRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitemradio"]') ?? [],
    );
    if (items.length === 0) return;
    const idx = items.findIndex((item) => item === document.activeElement);
    event.preventDefault();
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const nextIdx = idx === -1 ? 0 : (idx + delta + items.length) % items.length;
    items[nextIdx]?.focus();
  };

  return (
    <div
      ref={wrapRef}
      className={styles.switcherWrap}
      data-collapsed={collapsed ? 'true' : 'false'}
      data-testid="stakeholder-hat-switcher"
    >
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${displayName}, ${activeHat.badgeLabel}`}
        title={collapsed ? `${displayName} (${activeHat.badgeLabel})` : undefined}
        data-testid="stakeholder-hat-switcher-trigger"
        onClick={() => setOpen((prev) => !prev)}
      >
        <span
          className={styles.hatIconTile}
          style={cwVars(activeHat.cw, evening)}
          data-testid="stakeholder-hat-active-icon"
        >
          <ActiveIcon size={15} aria-hidden="true" />
        </span>
        <span className={styles.hatText}>
          <strong className={styles.hatName} data-testid="stakeholder-hat-active-name">
            {displayName}
          </strong>
          <span className={styles.hatBadge} data-testid="stakeholder-hat-badge">
            {activeHat.badgeLabel}
          </span>
        </span>
        <ChevronsUpDown size={13} className={styles.chevron} aria-hidden="true" />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Workspace hats"
          className={styles.menu}
          data-testid="stakeholder-hat-menu"
          onKeyDown={handleMenuKeyDown}
        >
          <div className={styles.menuHeader}>Switch workspace hat</div>
          {memberships.map((membership) => {
            const principal = membership.principal;
            const itemHat = getStakeholderHatDescriptor(principal?.principalKind);
            const ItemIcon = itemHat.Icon;
            const itemName = principal?.displayName?.trim() || itemHat.badgeLabel;
            const isCurrent = membership.id === resolvedActive?.id;
            const roleLabel =
              membership.title?.trim() || formatStakeholderRoleTier(membership.roleTier);
            return (
              <button
                key={membership.id}
                type="button"
                role="menuitemradio"
                aria-checked={isCurrent}
                className={styles.option}
                disabled={switchingId === membership.id}
                data-testid={`stakeholder-hat-option-${membership.id}`}
                data-hat-kind={itemHat.kind}
                onClick={() => void handleSelect(membership)}
              >
                <span className={styles.optionIcon} style={cwVars(itemHat.cw, evening)}>
                  <ItemIcon size={14} aria-hidden="true" />
                </span>
                <span className={styles.optionBody}>
                  <span className={styles.optionName}>{itemName}</span>
                  <span className={styles.optionMeta}>
                    {itemHat.badgeLabel} · {roleLabel}
                  </span>
                </span>
                {isCurrent ? (
                  <Check size={14} className={styles.checkIcon} aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
