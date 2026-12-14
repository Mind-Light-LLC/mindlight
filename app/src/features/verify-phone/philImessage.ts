/**
 * Text Phil goes to iMessage, not SMS (Dishant, 2026-10-26). Phil's iMessage
 * line runs through Photon (infra/aws/lib/imessageGatewayStack.ts), live in
 * production since 2026-10-25.
 *
 * Because Photon shared lines reject unknown senders with "This number didn't
 * recognize yours" unless the phone is registered in the Photon project user
 * pool (`POST /projects/{id}/users/` with `type: "shared"`), clicking Text Phil
 * verifies the visitor's mobile number via `verify-phone` (`intent:
 * 'public-imessage'`), auto-registers their E.164 phone in Photon, and then
 * opens `imessage:` while routing them to their existing account or account
 * creation (`/onboarding?phone=...&verified=1`).
 */
import { api } from '@api';

/** Phil's iMessage handle in E.164 form. */
export const PHIL_IMESSAGE_HANDLE: string | null = '+14156954023';

/** Human-readable contact number for Phil's iMessage line. */
export const PHIL_IMESSAGE_DISPLAY_NUMBER = '+1 (415) 695-4023';

/** Minimum seconds between verification code sends for the same mobile number. */
export const RESEND_COOLDOWN_SECONDS = 50;

/** Remaining cooldown seconds for a phone number given its last send timestamp. */
export function computeRemainingCooldownSeconds(
  lastSentAtMs: number | undefined,
  nowMs: number = Date.now(),
): number {
  if (lastSentAtMs === undefined) return 0;
  const remaining = RESEND_COOLDOWN_SECONDS - Math.floor((nowMs - lastSentAtMs) / 1000);
  return remaining > 0 ? remaining : 0;
}

/** Progressive enhancement: listen for incoming SMS/iMessage OTP via WebOTP API. */
export function subscribeWebOtpCode(onCode: (code: string) => void): () => void {
  if (
    typeof window === 'undefined' ||
    !('OTPCredential' in window) ||
    typeof navigator === 'undefined' ||
    !navigator.credentials?.get
  ) {
    return () => {};
  }
  const ctrl = new AbortController();
  void navigator.credentials
    .get({ signal: ctrl.signal, otp: { transport: ['sms'] } } as CredentialRequestOptions)
    .then((cred) => {
      const otp =
        cred && typeof cred === 'object' && 'code' in cred
          ? String((cred as { code?: unknown }).code ?? '').trim()
          : '';
      if (/^\d{6}$/.test(otp)) onCode(otp);
    })
    .catch(() => {});
  return () => ctrl.abort();
}

/** The Messages deep link. Apple's `imessage:` scheme opens a chat with the handle. */
export function imessageHref(handle: string): string {
  const trimmed = handle.trim();
  const normalized = trimmed.includes('@') ? trimmed : trimmed.replace(/[^\d+]/g, '');
  return `imessage:${normalized}`;
}

/**
 * Format a US/North American mobile number live as the user types into
 * `+1 (510) 579-9028`, while allowing clean single-keystroke backspacing.
 */
export function formatImessagePhoneInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '+1 (' || trimmed === '+1') return '';
  if (trimmed === '+') return '+';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (trimmed.startsWith('+') && digits[0] && digits[0] !== '1') {
    return `+${digits.slice(0, 15)}`;
  }
  const national = (digits.startsWith('1') ? digits.slice(1) : digits).slice(0, 10);
  if (!national) return '+1';
  if (national.length <= 3) {
    return `+1 (${national}`;
  }
  if (national.length <= 6) {
    return `+1 (${national.slice(0, 3)}) ${national.slice(3)}`;
  }
  return `+1 (${national.slice(0, 3)}) ${national.slice(3, 6)}-${national.slice(6, 10)}`;
}

/**
 * Format any US 10-digit or `+1` E.164 phone number as `+1 (510) 579-9028` for
 * display in status copy ("sent to +1 (510) 579-9028").
 */
export function formatImessagePhoneDisplay(raw: string): string {
  const e164 = normalizeImessagePhone(raw) || raw.trim();
  const digits = e164.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7, 11)}`;
  }
  if (digits.length === 10) {
    return `+1 (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
  }
  return formatImessagePhoneInput(e164) || e164;
}

/** Normalize a US 10/11-digit or E.164 phone input into `+1...` E.164 format. */
export function normalizeImessagePhone(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  if (trimmed.startsWith('+') && digits.length >= 8 && digits.length <= 15) {
    return `+${digits}`;
  }
  return '';
}

/** Build the onboarding route with the verified phone pre-attached. */
export function onboardingVerifiedPhoneHref(phone: string): string {
  const params = new URLSearchParams({
    phone: phone.trim(),
    verified: '1',
    source: 'homepage-imessage',
  });
  return `/onboarding?${params.toString()}`;
}

export interface PublicImessageSendResult {
  sent: boolean;
  phone: string;
  channel?: 'imessage' | 'sms';
  retryAfterSeconds?: number;
  error?: string;
}

export interface PublicImessageCheckResult {
  verified: boolean;
  phone: string;
  photonRegistered: boolean;
  assignedPhone: string;
  existingAccount: boolean;
  error?: string;
}

function readMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  if (err && typeof err === 'object') {
    const msg = (err as Record<string, unknown>).message ?? (err as Record<string, unknown>).error;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return fallback;
}

/** Send a 6-digit SMS verification code for the public Text Phil flow. */
export async function sendPublicImessagePhoneCode(
  rawPhone: string,
): Promise<PublicImessageSendResult> {
  const phone = normalizeImessagePhone(rawPhone);
  if (!phone) {
    return {
      sent: false,
      phone: '',
      error: 'Enter a valid mobile number (for example +1 415 555 0100).',
    };
  }
  const { data, error } = await api.invoke('verify-phone', {
    action: 'send',
    phone,
    intent: 'public-imessage',
  });
  if (error) {
    return {
      sent: false,
      phone,
      error: readMessage(error, 'Could not send a verification code. Please try again.'),
    };
  }
  const payload = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const retryAfterSeconds =
    typeof payload.retryAfterSeconds === 'number' && payload.retryAfterSeconds > 0
      ? Math.ceil(payload.retryAfterSeconds)
      : undefined;
  if (payload.sent === false) {
    return {
      sent: false,
      phone,
      ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
      error: readMessage(payload, 'Could not send a verification code. Please try again.'),
    };
  }
  const channel = payload.channel === 'imessage' ? 'imessage' : 'sms';
  return {
    sent: true,
    phone,
    channel,
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
  };
}

/** Check the 6-digit code, auto-register the phone in Photon, and check account link status. */
export async function checkPublicImessagePhoneCode(
  rawPhone: string,
  rawCode: string,
  fallbackHandle: string = PHIL_IMESSAGE_HANDLE ?? '+14156954023',
): Promise<PublicImessageCheckResult> {
  const phone = normalizeImessagePhone(rawPhone);
  const code = rawCode.trim().replace(/\s+/g, '');
  if (!phone) {
    return {
      verified: false,
      phone: '',
      photonRegistered: false,
      assignedPhone: fallbackHandle,
      existingAccount: false,
      error: 'Enter a valid mobile number.',
    };
  }
  if (!/^\d{4,10}$/.test(code)) {
    return {
      verified: false,
      phone,
      photonRegistered: false,
      assignedPhone: fallbackHandle,
      existingAccount: false,
      error: 'Enter the 6-digit verification code we texted you.',
    };
  }
  const { data, error } = await api.invoke('verify-phone', {
    action: 'check',
    phone,
    code,
    intent: 'public-imessage',
  });
  if (error) {
    return {
      verified: false,
      phone,
      photonRegistered: false,
      assignedPhone: fallbackHandle,
      existingAccount: false,
      error: readMessage(error, 'That verification code did not match. Please try again.'),
    };
  }
  const payload = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  if (payload.verified !== true) {
    return {
      verified: false,
      phone,
      photonRegistered: false,
      assignedPhone: fallbackHandle,
      existingAccount: false,
      error: readMessage(payload, 'That verification code did not match. Please try again.'),
    };
  }
  const assignedPhone =
    typeof payload.assignedPhone === 'string' && payload.assignedPhone.trim()
      ? payload.assignedPhone.trim()
      : fallbackHandle;
  return {
    verified: true,
    phone: typeof payload.phone === 'string' && payload.phone.trim() ? payload.phone.trim() : phone,
    photonRegistered: Boolean(payload.photonRegistered),
    assignedPhone,
    existingAccount: Boolean(payload.existingAccount),
  };
}

/** Messages exists on iPhone, iPad and Mac. Elsewhere the link opens nothing. */
export function isApplePlatform(nav: Pick<Navigator, 'userAgent' | 'platform'>): boolean {
  const ua = nav.userAgent;
  return (
    /iPhone|iPad|iPod|Macintosh|Mac OS X|darwin/i.test(ua) || /^Mac|^iP/i.test(nav.platform ?? '')
  );
}

/** What a reader on a non-Apple device is told, since no SMS fallback exists. */
export function imessageElsewhereNote(): string {
  return 'Phil answers over iMessage. Verify your mobile number here, then open Messages on your iPhone or Mac to text Phil.';
}

export const IMESSAGE_UNCONFIGURED_NOTE =
  'Text Phil opens iMessage. The line is live; its handle is not recorded in this build yet.';
