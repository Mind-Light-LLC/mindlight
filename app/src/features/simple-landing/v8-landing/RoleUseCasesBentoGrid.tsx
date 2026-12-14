import React from 'react';
import styles from './landingEcosystemBento.module.css';
import shellStyles from './landingShell.module.css';
import type { AudienceRoleKey } from './positionPersonasData';
import type { BentoLayoutVariant, RoleUseCaseCard } from './roleUseCasesBentoData';

const LAYOUT_CLASS_BY_VARIANT: Record<BentoLayoutVariant, string> = {
  'charities-default': '',
  'donors-tall-left': styles.layoutDonorsTallLeft,
  'foundations-asymmetric': styles.layoutFoundationsAsymmetric,
  'board-featured-right': styles.layoutBoardFeaturedRight,
  'corporate-wide-bottom': styles.layoutCorporateWideBottom,
  'beneficiaries-mosaic': styles.layoutBeneficiariesMosaic,
};

export function RoleUseCasesBentoGrid({
  activeRole,
  layoutVariant,
  cards,
}: {
  activeRole: AudienceRoleKey;
  layoutVariant: BentoLayoutVariant;
  cards: ReadonlyArray<RoleUseCaseCard>;
}): JSX.Element {
  return (
    <div
      key={activeRole}
      className={`${styles.roleBentoGrid} ${LAYOUT_CLASS_BY_VARIANT[layoutVariant]}`}
      data-testid={`role-bento-grid-${activeRole}`}
    >
      {cards.map((card) => (
        <article
          key={card.id}
          className={styles.roleCard}
          style={{
            gridArea: card.slot,
            ['--card-accent' as string]: card.accentHex,
            ['--card-rgb' as string]: card.accentRgb,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span className={styles.roleCardBadge}>{card.badge}</span>
            <h3 className={`${shellStyles.mlSerif} ${styles.roleCardTitle}`}>{card.title}</h3>
            <p className={styles.roleCardDesc}>{card.description}</p>
          </div>

          <ol className={styles.timelineWell} aria-label={`${card.title} over time`}>
            {card.timeline.map((item, idx) => (
              <li key={item.when} className={styles.timelineStep}>
                <span className={styles.timelineRail} aria-hidden="true">
                  <span
                    className={styles.timelineDot}
                    style={{
                      background: card.accentHex,
                      boxShadow: `0 0 10px rgba(${card.accentRgb}, 0.55)`,
                    }}
                  />
                  {idx < card.timeline.length - 1 ? (
                    <span
                      className={styles.timelineLine}
                      style={{
                        background: `linear-gradient(180deg, rgba(${card.accentRgb}, 0.45), rgba(${card.accentRgb}, 0.1))`,
                      }}
                    />
                  ) : null}
                </span>
                <span className={styles.timelineContent}>
                  <span className={styles.timelineWhen} style={{ color: card.accentHex }}>
                    {item.when}
                  </span>
                  <span className={styles.timelineText}>{item.step}</span>
                </span>
              </li>
            ))}
          </ol>
        </article>
      ))}
    </div>
  );
}
