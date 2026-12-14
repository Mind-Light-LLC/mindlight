/**
 * Dedicated split-screen verification page for "Text Phil" (`/verify-phone`).
 *
 * Matches the `/login` split-screen aesthetic (dark brand showcase on the left,
 * warm cream panel with Mind Light mark, white verification card, and legal
 * footer on the right) and separates phone entry, 6-digit code verification,
 * and iMessage activation into clear dedicated steps. No em dashes in public copy.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowUpRight, CheckCircle2, MessageCircle, ShieldCheck } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { PRIVACY_POLICY_ROUTE, TERMS_ROUTE } from '@lib/legal/legalVersions';
import { mediaBelow } from '@styles/breakpoints';
import * as philImessage from './philImessage';

const WORKSPACE_CONNECT_PATH = '/login?prompt=email';

export interface TextPhilVerifyPageProps {
  imessageHandle?: string | null;
  apple?: boolean;
}

type VerifyStep = 'enter-phone' | 'enter-code' | 'verified';

const VERIFY_PAGE_CSS = `.vp-main{min-height:100dvh;width:100%;background:#080808;display:flex;font-family:"Inter",-apple-system,BlinkMacSystemFont,sans-serif}.vp-brand{flex:1.4;position:relative;display:flex;align-items:center;justify-content:center;background:#050505;padding:var(--ml-fit-hero-padding,3.5rem);border-right:1px solid rgba(212,175,55,0.08)}.vp-brand-inner{position:relative;z-index:2;max-width:560px;width:100%}.vp-brand-pill{display:inline-flex;align-items:center;gap:.5rem;padding:.35rem .75rem;border-radius:999px;background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.25);color:#D4AF37;font-size:.78rem;font-weight:600;margin-bottom:1.25rem}.vp-brand-title{color:#fff;font-size:clamp(2rem,4.2vw,2.75rem);font-weight:900;line-height:1.18;letter-spacing:-.04em;margin-bottom:1rem}.vp-brand-lede{color:rgba(255,255,255,0.68);font-size:1.02rem;line-height:1.6;margin-bottom:2rem;max-width:500px}.vp-brand-card{border-radius:16px;padding:1.5rem;background:rgba(212,175,55,0.03);border:1px solid rgba(212,175,55,0.15);display:flex;flex-direction:column;gap:.85rem}.vp-brand-how{display:flex;align-items:center;gap:.6rem;color:#D4AF37;font-size:.85rem;font-weight:700}.vp-brand-step{margin:0;color:rgba(255,255,255,0.85);font-size:.92rem}.vp-form-panel{flex:1.2;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:var(--ml-fit-login-padding,2.5rem);background:linear-gradient(180deg,#F8F4EA 0%,#F4EEE1 100%);min-width:0}.vp-center{width:100%;max-width:420px;display:flex;flex-direction:column;align-items:center;flex:1;justify-content:center}.vp-logo{height:72px;margin-bottom:.75rem}.vp-card{width:100%;box-sizing:border-box;background:#fff;border:1px solid #e9e5dc;border-radius:20px;padding:clamp(1.4rem,2.8vh,2.25rem) clamp(1.25rem,2vw,2rem);box-shadow:0 8px 32px rgba(0,0,0,0.04);display:flex;flex-direction:column;gap:1.2rem}.vp-top-bar{display:flex;justify-content:space-between;align-items:center}.vp-stack{display:flex;flex-direction:column;gap:1.1rem}.vp-field{display:flex;flex-direction:column;gap:.45rem}.vp-row{display:flex;gap:.75rem}.vp-back,.vp-email-link{display:inline-flex;align-items:center;gap:.4rem;color:#475569;font-size:.875rem;font-weight:600;text-decoration:none}.vp-email-link{justify-content:center;width:100%}.vp-badge{font-size:.75rem;font-weight:700;color:#92700c;background:rgba(212,175,55,0.14);padding:.25rem .65rem;border-radius:999px}.vp-h1{font-size:1.65rem;font-weight:800;color:#0f172a;margin:0 0 .45rem}.vp-h1-ok{font-size:1.6rem;font-weight:800;color:#0f172a;margin:0}.vp-ok-head{display:flex;align-items:center;gap:.5rem;color:#15803d}.vp-lead{color:#475569;font-size:.93rem;line-height:1.6;margin:0}.vp-label{font-size:.85rem;font-weight:600;color:#1e293b}.vp-input,.vp-input-code{width:100%;padding:.85rem 1rem;border-radius:10px;border:1px solid #cbd5e1;font-size:1rem;color:#0f172a;box-sizing:border-box}.vp-input-code{font-size:1.25rem;font-weight:700;letter-spacing:.2em}.vp-primary-btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;width:100%;padding:.9rem 1.2rem;border-radius:10px;border:none;background:#D4AF37;color:#0f172a;font-size:.95rem;font-weight:700;text-decoration:none;box-sizing:border-box;cursor:pointer}.vp-secondary-btn{flex:1;padding:.75rem 1rem;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#1e293b;font-size:.875rem;font-weight:600;cursor:pointer}.vp-secondary-btn:disabled{opacity:.55;cursor:not-allowed}.vp-outline-link{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;width:100%;padding:.85rem 1.2rem;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:.92rem;font-weight:600;text-decoration:none;box-sizing:border-box}.vp-note{margin:0;padding:.75rem .9rem;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;color:#334155;font-size:.875rem;line-height:1.5}.vp-error{width:100%;box-sizing:border-box;margin-top:1rem;background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;padding:.9rem 1rem;border-radius:12px;font-weight:700;font-size:.85rem}.vp-footer{width:100%;max-width:420px;margin-top:1rem;text-align:center;font-size:11px;color:#8c857e}.vp-footer a{color:#6b7280;text-decoration:underline}@media ${mediaBelow('lg')}{.vp-main{flex-direction:column}.vp-brand{display:none!important}.vp-form-panel{padding:1.25rem 1rem 1rem!important}}`;

const BRAND_STEPS = [
  '1. Enter your mobile number to receive a 6-digit verification code from Phil over iMessage (with SMS backup).',
  "2. Confirm the 6-digit code on the next step to register your number on Phil's shared iMessage line.",
  '3. Open Messages to text Phil immediately, or continue into your nonprofit workspace.',
];

function VerifyBrandPanel(): JSX.Element {
  return (
    <div className="vp-brand">
      <div className="vp-brand-inner">
        <div className="vp-brand-pill">
          <MessageCircle size={14} aria-hidden="true" />
          <span>Phil on iMessage</span>
        </div>
        <h2 className="vp-brand-title">
          Your Nonprofit Record,
          <br />
          <span style={{ color: '#D4AF37' }}>One Text Away</span>
        </h2>
        <p className="vp-brand-lede">
          Verify your mobile number once so Phil&apos;s iMessage line recognizes your phone. Ask
          about grants, restricted funds, donor history, or upcoming deadlines with citations from
          your workspace record.
        </p>
        <div className="vp-brand-card">
          <div className="vp-brand-how">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>HOW CONNECTION WORKS</span>
          </div>
          {BRAND_STEPS.map((s) => (
            <p key={s} className="vp-brand-step">
              {s}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function TextPhilVerifyPage({
  imessageHandle = philImessage.PHIL_IMESSAGE_HANDLE,
  apple,
}: TextPhilVerifyPageProps = {}): JSX.Element {
  const [searchParams] = useSearchParams();
  const rawQueryPhone = searchParams.get('phone') ?? '';
  const normalizedQueryPhone = philImessage.normalizeImessagePhone(rawQueryPhone);
  const initialPhone = philImessage.formatImessagePhoneInput(rawQueryPhone);
  const shouldAutoSend = Boolean(
    imessageHandle && normalizedQueryPhone && searchParams.get('intent') !== 'connect-workspace',
  );
  const onApple =
    apple ?? (typeof navigator !== 'undefined' && philImessage.isApplePlatform(navigator));

  const [step, setStep] = useState<VerifyStep>('enter-phone');
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [codeInput, setCodeInput] = useState('');
  const [deliveryChannel, setDeliveryChannel] = useState<'imessage' | 'sms'>('imessage');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [busy, setBusy] = useState(shouldAutoSend);
  const [error, setError] = useState<string | null>(null);
  const [verifiedState, setVerifiedState] = useState<philImessage.PublicImessageCheckResult | null>(
    null,
  );
  const lastSentAtByPhoneRef = useRef<Map<string, number>>(new Map());
  const autoSentPhoneRef = useRef<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const id = window.setInterval(() => setResendCooldown((p) => (p <= 1 ? 0 : p - 1)), 1000);
    return () => window.clearInterval(id);
  }, [resendCooldown]);

  useEffect(
    () => (step === 'enter-code' ? philImessage.subscribeWebOtpCode(setCodeInput) : undefined),
    [step],
  );

  const sendCodeForPhone = useCallback(async (rawPhone: string) => {
    const normalizedPhone = philImessage.normalizeImessagePhone(rawPhone);
    const lastSent = normalizedPhone
      ? lastSentAtByPhoneRef.current.get(normalizedPhone)
      : undefined;
    const remainingSec = philImessage.computeRemainingCooldownSeconds(lastSent);
    if (remainingSec > 0) {
      setResendCooldown(remainingSec);
      setPhoneInput(philImessage.formatImessagePhoneDisplay(normalizedPhone));
      setStep('enter-code');
      setError(`Please wait ${remainingSec}s before requesting another verification code.`);
      setBusy(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await philImessage.sendPublicImessagePhoneCode(rawPhone);
      if (!res.sent) {
        if (res.retryAfterSeconds) {
          setResendCooldown(res.retryAfterSeconds);
          setStep('enter-code');
        }
        setError(res.error ?? 'Could not send a verification code. Please try again.');
        return;
      }
      lastSentAtByPhoneRef.current.set(res.phone, Date.now());
      setResendCooldown(res.retryAfterSeconds ?? philImessage.RESEND_COOLDOWN_SECONDS);
      setPhoneInput(philImessage.formatImessagePhoneDisplay(res.phone));
      setDeliveryChannel(res.channel ?? 'imessage');
      setStep('enter-code');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!shouldAutoSend || autoSentPhoneRef.current === normalizedQueryPhone) return;
    autoSentPhoneRef.current = normalizedQueryPhone;
    void sendCodeForPhone(normalizedQueryPhone);
  }, [normalizedQueryPhone, sendCodeForPhone, shouldAutoSend]);

  const handleSendCode = async (event?: FormEvent) => {
    event?.preventDefault();
    await sendCodeForPhone(phoneInput);
  };

  const handleVerifyCode = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const fallback = imessageHandle ?? '+14156954023';
      const res = await philImessage.checkPublicImessagePhoneCode(phoneInput, codeInput, fallback);
      if (!res.verified) {
        setError(res.error ?? 'That verification code did not match. Please try again.');
        return;
      }
      setVerifiedState(res);
      setStep('verified');
    } finally {
      setBusy(false);
    }
  };

  const assignedHandle = verifiedState?.assignedPhone || imessageHandle || '+14156954023';
  const badgeText =
    step === 'enter-phone' ? 'Step 1 of 2' : step === 'enter-code' ? 'Step 2 of 2' : 'Connected';
  const rawDisplay = verifiedState?.phone || phoneInput;
  const formattedPhone = philImessage.formatImessagePhoneDisplay(rawDisplay);
  const hasAcct = Boolean(verifiedState?.existingAccount);
  const nextHref = hasAcct
    ? WORKSPACE_CONNECT_PATH
    : philImessage.onboardingVerifiedPhoneHref(verifiedState?.phone ?? '');
  const nextLabel = hasAcct ? 'Continue to your workspace' : 'Create your account';
  const verifiedSummary = hasAcct
    ? `Your number (${formattedPhone}) is verified and connected to your Mind Light account. Text Phil over iMessage.`
    : `Your number (${formattedPhone}) is verified and registered with Phil on iMessage. Open iMessage or continue to create your account.`;
  const codeHint =
    deliveryChannel === 'imessage'
      ? 'Check your iMessage thread from Phil or your text messages.'
      : 'Check your text messages for the code.';

  const handleChangeNumber = () => {
    setError(null);
    setCodeInput('');
    setStep('enter-phone');
  };

  return (
    <main className="vp-main">
      <style>{VERIFY_PAGE_CSS}</style>
      <VerifyBrandPanel />
      <div className="vp-form-panel">
        <div className="vp-center">
          <img src="/images/mind-light-logo.svg" alt="Mind Light" className="vp-logo" />
          <div className="vp-card">
            <div className="vp-top-bar">
              <Link to="/" className="vp-back">
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Back to overview</span>
              </Link>
              <span className="vp-badge">{badgeText}</span>
            </div>

            {!imessageHandle ? (
              <div>
                <h1 className="vp-h1">Text Phil over iMessage</h1>
                <p role="status" className="vp-lead">
                  {philImessage.IMESSAGE_UNCONFIGURED_NOTE}
                </p>
              </div>
            ) : null}

            {imessageHandle && step === 'enter-phone' ? (
              <form onSubmit={handleSendCode} className="vp-stack">
                <div>
                  <h1 className="vp-h1">Text Phil over iMessage</h1>
                  <p className="vp-lead">
                    Enter your mobile number to connect with Phil over iMessage. We will send you a
                    6-digit verification code and register your number on Phil&apos;s line.
                  </p>
                </div>
                {!onApple ? (
                  <p role="status" className="vp-note">
                    {philImessage.imessageElsewhereNote()}
                  </p>
                ) : null}
                <div className="vp-field">
                  <label htmlFor="text-phil-phone-input" className="vp-label">
                    Mobile number
                  </label>
                  <input
                    id="text-phil-phone-input"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+1 (510) 579-9028"
                    value={phoneInput}
                    onChange={(e) =>
                      setPhoneInput(philImessage.formatImessagePhoneInput(e.target.value))
                    }
                    className="vp-input"
                  />
                </div>
                <button type="submit" disabled={busy} className="vp-primary-btn">
                  {busy ? 'Sending code...' : 'Send verification code'}
                </button>
                <Link to={WORKSPACE_CONNECT_PATH} className="vp-email-link">
                  Connect with work email instead
                </Link>
              </form>
            ) : null}

            {imessageHandle && step === 'enter-code' ? (
              <form onSubmit={handleVerifyCode} className="vp-stack">
                <div>
                  <h1 className="vp-h1">Enter your 6-digit code</h1>
                  <p id="text-phil-code-hint" role="status" className="vp-lead">
                    Enter the 6-digit verification code sent to {formattedPhone} to activate
                    iMessage with Phil. {codeHint}
                  </p>
                </div>
                <div className="vp-field">
                  <label htmlFor="text-phil-code-input" className="vp-label">
                    Verification code
                  </label>
                  <input
                    id="text-phil-code-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    aria-describedby="text-phil-code-hint"
                    placeholder="123456"
                    maxLength={6}
                    pattern="\d{6}"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="vp-input-code"
                  />
                </div>
                <button type="submit" disabled={busy} className="vp-primary-btn">
                  {busy ? 'Verifying...' : 'Verify and connect'}
                </button>
                <div className="vp-row">
                  <button
                    type="button"
                    disabled={busy || resendCooldown > 0}
                    onClick={() => void handleSendCode()}
                    className="vp-secondary-btn"
                  >
                    {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend code'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleChangeNumber}
                    className="vp-secondary-btn"
                  >
                    Change number
                  </button>
                </div>
              </form>
            ) : null}

            {imessageHandle && step === 'verified' && verifiedState ? (
              <div className="vp-stack">
                <div className="vp-ok-head">
                  <CheckCircle2 size={22} aria-hidden="true" />
                  <h1 className="vp-h1-ok">iMessage connected</h1>
                </div>
                <p role="status" className="vp-lead">
                  {verifiedSummary}
                </p>
                {!onApple ? (
                  <p className="vp-lead">{philImessage.imessageElsewhereNote()}</p>
                ) : null}
                <a href={philImessage.imessageHref(assignedHandle)} className="vp-primary-btn">
                  <MessageCircle size={16} strokeWidth={2} aria-hidden="true" />
                  <span>Open iMessage with Phil</span>
                  <ArrowUpRight size={15} strokeWidth={2.2} aria-hidden="true" />
                </a>
                <Link to={nextHref} className="vp-outline-link">
                  <span>{nextLabel}</span>
                  <ArrowUpRight size={15} strokeWidth={2.2} aria-hidden="true" />
                </Link>
              </div>
            ) : null}
          </div>
          {error ? (
            <p role="alert" className="vp-error">
              {error}
            </p>
          ) : null}
        </div>
        <div className="vp-footer">
          <span>Encrypted · © 2026 Mind Light, PBC · </span>
          <Link to={PRIVACY_POLICY_ROUTE}>Privacy</Link> · <Link to={TERMS_ROUTE}>Terms</Link>
        </div>
      </div>
    </main>
  );
}
