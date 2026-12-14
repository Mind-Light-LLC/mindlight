import type { CSSProperties } from 'react';
import { BadgeCheck, ShieldCheck } from 'lucide-react';
import { StatusPill } from '@components/ui/StatusPill';
import { StoreCallout } from '@components/ui/StoreCallout';
import { WorkspaceMark } from '@components/ui/WorkspaceMark';
import { useMlScene } from '@hooks/useMlScene';
import { customWorkspaceRailVars, workspaceColorById } from '@lib/workspaceVisualIdentity';
import type { WorkspacePack } from './packModel';
import { PackCardRow } from './PackCardRow';
import { PackListRow } from './PackListRow';
import { SectionLabel } from './SectionLabel';
import { STORE_COPY } from './storeCopy';
import { formatCount, formatReviewed, formatUsedBy } from './storeFormat';
import type { ListMapping } from './storeMapping';
import styles from './storePane.module.css';

export interface PackPreviewProps {
  pack: WorkspacePack;
  mapping: readonly ListMapping[];
  previewExpanded?: boolean;
  now?: Date;
}

export function PackPreview({ pack, mapping, previewExpanded = false, now }: PackPreviewProps) {
  const evening = useMlScene() === 'evening';
  const color = workspaceColorById(pack.colorId);
  const vars: CSSProperties = {
    ...customWorkspaceRailVars(color.id, evening),
    '--gs-deep': evening ? color.eveningHex : color.deepHex,
  } as CSSProperties;

  const listTitleByKey = new Map<string, string>(pack.lists.map((item) => [item.key, item.title]));
  const mappingByListKey = new Map<string, ListMapping>(
    mapping.map((item) => [item.listKey, item]),
  );

  const structureText =
    pack.origin.kind === 'nonprofit'
      ? STORE_COPY.structureOnlyNonprofit(pack.origin.orgName, pack.lists[0]?.title)
      : STORE_COPY.structureOnlyMindLight;

  return (
    <section
      className={styles.preview}
      style={vars}
      aria-label={STORE_COPY.previewAriaLabel(pack.name)}
      data-preview-expanded={previewExpanded ? 'true' : undefined}
    >
      <div className={styles.previewHead}>
        <WorkspaceMark iconId={pack.iconId} colorId={pack.colorId} size={48} />
        <div className={styles.previewHeadText}>
          <h3 className={styles.previewTitle}>{pack.name}</h3>
          <p className={styles.previewAuthor}>
            {pack.origin.kind === 'nonprofit' ? (
              <>
                <span>{STORE_COPY.previewSharedBy(pack.origin.orgName, pack.origin.city)}</span>
                {pack.origin.verified ? (
                  <BadgeCheck size={13} aria-hidden="true" className={styles.previewAuthorBadge} />
                ) : null}
              </>
            ) : (
              <span>{STORE_COPY.previewMadeByMindLight}</span>
            )}
          </p>
        </div>
      </div>

      {pack.origin.kind === 'nonprofit' && (pack.origin.verified || pack.review) ? (
        <div className={styles.pillRow}>
          {pack.origin.verified ? (
            <StatusPill tone="success" icon={BadgeCheck}>
              {STORE_COPY.previewVerified}
            </StatusPill>
          ) : null}
          {pack.review ? (
            <>
              <StatusPill tone="neutral" icon={ShieldCheck}>
                {formatReviewed(pack.review.reviewedOn, now)}
              </StatusPill>
              <StatusPill tone="neutral">{formatUsedBy(pack.review.usedBy)}</StatusPill>
            </>
          ) : null}
        </div>
      ) : null}

      <div className={styles.previewSection}>
        <SectionLabel
          label={STORE_COPY.whatYouGet}
          count={formatCount(pack.cards.length, 'card')}
        />
        <ul className={previewExpanded ? styles.cardGridExpanded : styles.cardList}>
          {pack.cards.map((card) => (
            <PackCardRow
              key={card.key}
              card={card}
              colorId={pack.colorId}
              listTitleByKey={listTitleByKey}
              expanded={previewExpanded}
            />
          ))}
        </ul>
      </div>

      {pack.lists.length > 0 ? (
        <div className={styles.previewSection}>
          <SectionLabel
            label={STORE_COPY.listsHeading}
            count={formatCount(pack.lists.length, 'list')}
          />
          <ul className={styles.listRows}>
            {pack.lists.map((packList) => (
              <PackListRow
                key={packList.key}
                list={packList}
                mapping={
                  mappingByListKey.get(packList.key) ?? {
                    listKey: packList.key,
                    target: { kind: 'new' },
                  }
                }
              />
            ))}
          </ul>
        </div>
      ) : null}

      <StoreCallout tone="success" icon={ShieldCheck}>
        {structureText}
      </StoreCallout>
    </section>
  );
}
