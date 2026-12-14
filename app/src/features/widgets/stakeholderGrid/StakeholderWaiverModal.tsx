import React from 'react';
import Modal from '@components/ui/Modal';
import { PhilVolunteerWaiverModal, type VolunteerOnboardingSubmission } from '@features/phil';
import styles from './stakeholderGrid.module.css';
import paletteStyles from './stakeholderPalette.module.css';

const WAIVER_TEMPLATES: Readonly<Record<'en' | 'es', string>> = {
  en: 'Oak Street Community Services Volunteer Release: I agree to follow site safety rules, respect participant confidentiality, and complete required orientation.',
  es: 'Exencion de Voluntariado de Oak Street Community Services: Acepto cumplir las normas de seguridad del sitio y proteger la confidencialidad de los participantes.',
};

export interface StakeholderWaiverModalProps {
  shiftId: string;
  orgName: string;
  waiverLang: 'en' | 'es';
  onChangeLang: (lang: 'en' | 'es') => void;
  onSubmit: (submission: VolunteerOnboardingSubmission) => void;
  onClose: () => void;
}

export function StakeholderWaiverModal({
  shiftId,
  orgName,
  waiverLang,
  onChangeLang,
  onSubmit,
  onClose,
}: StakeholderWaiverModalProps) {
  return (
    <Modal isOpen onClose={onClose} size="md" aria-label="Volunteer shift waiver">
      <div
        className={`${styles.modalScope} ${paletteStyles.palette}`}
        style={{ padding: '0.75rem 1rem' }}
      >
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
          {(['en', 'es'] as const).map((lang) => (
            <button
              key={lang}
              type="button"
              className={styles.spanBtn}
              aria-pressed={waiverLang === lang}
              onClick={() => onChangeLang(lang)}
            >
              {lang === 'en' ? 'English' : 'Espanol'}
            </button>
          ))}
        </div>
        <PhilVolunteerWaiverModal
          shiftId={shiftId}
          orgName={orgName}
          waiverTemplateText={WAIVER_TEMPLATES[waiverLang]}
          waiverTemplateVersion={`2026.1-${waiverLang}`}
          onSubmit={onSubmit}
          onCancel={onClose}
        />
      </div>
    </Modal>
  );
}
