import React from 'react';
import { X } from 'lucide-react';
import { ECOSYSTEM_INTEGRATIONS } from './ecosystemBentoData';
import { IntegrationBrandMark } from './IntegrationBrandMarks';
import styles from './landingEcosystemBento.module.css';
import shellStyles from './landingShell.module.css';

export interface EcosystemIntegrationsModalProps {
  onClose: () => void;
}

export function EcosystemIntegrationsModal({
  onClose,
}: EcosystemIntegrationsModalProps): JSX.Element {
  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Mind Light Integrations Overview"
      data-testid="integrations-overview-modal"
      onClick={onClose}
    >
      <div className={styles.modalPanel} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <div className={styles.sectionKicker}>Connected Stack</div>
            <h3 className={shellStyles.mlSerif} style={{ margin: '4px 0 0', fontSize: 26 }}>
              Every integration, and why we connect it
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close integrations overview"
            onClick={onClose}
            style={{
              width: 38,
              height: 38,
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.16)',
              background: 'rgba(255,255,255,0.06)',
              color: '#f8f7f4',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.modalGrid}>
          {ECOSYSTEM_INTEGRATIONS.map((item) => (
            <div key={item.id} className={styles.modalItem}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontWeight: 800,
                    fontSize: 14,
                  }}
                >
                  <IntegrationBrandMark id={item.id} />
                  {item.name}
                </span>
                <span style={{ fontSize: 11, fontWeight: 700, color: item.accent }}>
                  {item.syncMode}
                </span>
              </div>
              <div style={{ fontSize: 12.5, lineHeight: 1.45, color: 'rgba(244,244,245,0.76)' }}>
                {item.why}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
