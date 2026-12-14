import { useEffect } from 'react';
import { legalAssentApi } from '@api';

/**
 * A person coming back from Google has no OTP step to record assent in, so the
 * ticked checkbox is carried across the redirect in sessionStorage and recorded
 * once we know who they are. Lives at page level because the sign-in panel has
 * already unmounted by the time the person returns signed in.
 */
export const GOOGLE_ASSENT_KEY = 'ml.stakeholderGoogleAssent';

export function useRecordGoogleSignupAssent(userId: string | null): void {
  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;
    if (window.sessionStorage.getItem(GOOGLE_ASSENT_KEY) !== '1') return;
    window.sessionStorage.removeItem(GOOGLE_ASSENT_KEY);
    void legalAssentApi
      .recordSignupAssent(userId, 'stakeholder-role-door-google')
      .catch(() => null);
  }, [userId]);
}
