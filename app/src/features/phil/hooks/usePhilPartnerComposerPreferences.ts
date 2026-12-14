import { useCallback, useEffect, useRef, useState } from 'react';
import { CANDID_NEWS_STORAGE_KEY, PARTNER_PLUGINS_STORAGE_KEY } from './philViewLogicConstants';

export function usePhilPartnerComposerPreferences() {
  const [activePartnerPlugins, setActivePartnerPlugins] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(PARTNER_PLUGINS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [candidIncludeNews, setCandidIncludeNews] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(CANDID_NEWS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const partnerSendBundleRef = useRef({
    activePartnerPlugins,
    candidIncludeNews,
  });
  partnerSendBundleRef.current = { activePartnerPlugins, candidIncludeNews };

  useEffect(() => {
    try {
      localStorage.setItem(PARTNER_PLUGINS_STORAGE_KEY, JSON.stringify(activePartnerPlugins));
    } catch {
      /* ignore */
    }
  }, [activePartnerPlugins]);

  useEffect(() => {
    try {
      localStorage.setItem(CANDID_NEWS_STORAGE_KEY, candidIncludeNews ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [candidIncludeNews]);

  useEffect(() => {
    if (!activePartnerPlugins.includes('candid')) {
      setCandidIncludeNews((n) => (n ? false : n));
    }
  }, [activePartnerPlugins]);

  const togglePartnerPlugin = useCallback((id: string) => {
    setActivePartnerPlugins((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  }, []);

  return {
    activePartnerPlugins,
    setActivePartnerPlugins,
    candidIncludeNews,
    setCandidIncludeNews,
    partnerSendBundleRef,
    togglePartnerPlugin,
  };
}
