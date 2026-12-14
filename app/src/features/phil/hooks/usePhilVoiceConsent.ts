import { useCallback, useState } from 'react';
import {
  PHIL_VOICE_CONSENT_STORAGE_KEY,
  readPhilVoiceConsentFromStorage,
} from '../constants/philVoice';

function readConsent(): boolean {
  return readPhilVoiceConsentFromStorage();
}

export function usePhilVoiceConsent() {
  const [granted, setGranted] = useState(readConsent);
  const [modalOpen, setModalOpen] = useState(false);

  const grant = useCallback(() => {
    try {
      window.localStorage.setItem(PHIL_VOICE_CONSENT_STORAGE_KEY, '1');
    } catch {
      /* ignore */
    }
    setGranted(true);
    setModalOpen(false);
  }, []);

  const openModal = useCallback(() => setModalOpen(true), []);
  const dismissModal = useCallback(() => setModalOpen(false), []);

  return {
    voiceConsentGranted: granted,
    consentModalOpen: modalOpen,
    openConsentModal: openModal,
    dismissConsentModal: dismissModal,
    grantVoiceConsent: grant,
  };
}
