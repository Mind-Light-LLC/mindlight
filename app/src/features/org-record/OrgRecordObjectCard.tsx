import type { ReactNode } from 'react';
import { BadgeCheck, FileText, FolderOpen, Landmark, Layers } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { whiteSafeFill } from '@styles/accentCta';
import styles from './orgRecord.module.css';
import type { OrgRecordCtaTarget, OrgRecordObject, OrgRecordObjectId } from './types';

const TAB_FOR_OBJECT: Record<OrgRecordObjectId, string> = {
  identity: 'home',
  programs: 'programs',
  money: 'financials',
  grants: 'grants',
  knowledge: 'home',
};

function iconFor(id: OrgRecordObjectId): ReactNode {
  if (id === 'identity') return <BadgeCheck size={17} />;
  if (id === 'programs') return <Layers size={17} />;
  if (id === 'money') return <Landmark size={17} />;
  if (id === 'grants') return <FileText size={17} />;
  return <FolderOpen size={17} />;
}

function valueKeyFor(object: OrgRecordObject): string {
  if (object.state === 'gap') return `objects.${object.id}.valueGap`;
  if (object.state === 'empty') return `objects.${object.id}.valueEmpty`;
  return `objects.${object.id}.value`;
}

export interface OrgRecordObjectCardProps {
  object: OrgRecordObject;
  onActivateGap: (target: OrgRecordCtaTarget) => void;
}

export function OrgRecordObjectCard({ object, onActivateGap }: OrgRecordObjectCardProps) {
  const { t } = useTranslation('orgRecord');
  const accent = DASHBOARD_TAB_ACCENTS[TAB_FOR_OBJECT[object.id]] ?? DASHBOARD_TAB_ACCENTS.home;
  const isGap = object.state === 'gap';
  const body = (
    <>
      <span className={styles.ico} style={{ background: whiteSafeFill(accent) }} aria-hidden="true">
        {iconFor(object.id)}
      </span>
      <p className={styles.label}>{t(`objects.${object.id}.label`)}</p>
      <p className={styles.value}>{t(valueKeyFor(object))}</p>
      <p className={styles.source}>{t(`source.${object.sourceKind}`)}</p>
      {isGap && object.ctaTarget ? (
        <p className={styles.cta}>{t(`objects.${object.id}.cta`)}</p>
      ) : null}
    </>
  );

  if (isGap && object.ctaTarget) {
    const target = object.ctaTarget;
    return (
      <button
        type="button"
        className={styles.cardCta}
        onClick={() => onActivateGap(target)}
        data-testid={`org-record-${object.id}`}
        data-gap="true"
      >
        {body}
      </button>
    );
  }

  return (
    <div className={styles.card} data-testid={`org-record-${object.id}`} data-gap="false">
      {body}
    </div>
  );
}
