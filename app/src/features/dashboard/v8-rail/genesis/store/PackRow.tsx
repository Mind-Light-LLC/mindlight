import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { StatusPill } from '@components/ui/StatusPill';
import { WorkspaceMark } from '@components/ui/WorkspaceMark';
import { customWorkspaceRailVars } from '@lib/workspaceVisualIdentity';
import type { WorkspacePack } from './packModel';
import { STORE_COPY } from './storeCopy';
import styles from './storePane.module.css';

export interface PackRowProps {
  pack: WorkspacePack;
  selected: boolean;
  onSelect: (id: string) => void;
}

export function PackRow({ pack, selected, onSelect }: PackRowProps) {
  const isNonprofit = pack.origin.kind === 'nonprofit';
  const rowClasses = [
    styles.packRowBtn,
    isNonprofit ? styles.packRowBtnShared : '',
    selected ? styles.packRowBtnSelected : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <li>
      <button
        type="button"
        className={rowClasses}
        style={customWorkspaceRailVars(pack.colorId, false)}
        aria-pressed={selected}
        data-pack-id={pack.id}
        onClick={() => onSelect(pack.id)}
      >
        <WorkspaceMark iconId={pack.iconId} colorId={pack.colorId} size={28} />
        <span className={styles.packRowText}>
          <span className={styles.packRowName}>{pack.name}</span>
          <span className={styles.packRowSub}>
            {pack.origin.kind === 'nonprofit' ? STORE_COPY.byOrg(pack.origin.orgName) : pack.blurb}
          </span>
          {pack.origin.kind === 'nonprofit' ? (
            <span className={styles.packRowChips}>
              {pack.origin.verified ? (
                <StatusPill tone="success" icon={BadgeCheck} size="sm" bare>
                  {STORE_COPY.rowVerified}
                </StatusPill>
              ) : null}
              {pack.review ? (
                <>
                  <StatusPill tone="neutral" icon={ShieldCheck} size="sm" bare>
                    {STORE_COPY.rowReviewed}
                  </StatusPill>
                  <StatusPill tone="neutral" size="sm" bare>
                    {STORE_COPY.rowUsedBy(pack.review.usedBy)}
                  </StatusPill>
                </>
              ) : null}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}
