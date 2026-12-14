import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { useAlertDialog } from '@components/ui/AlertDialog';

export type MfaStep = 'initial' | 'setup' | 'active';

type EnrollResult = { id?: string; totp?: { qr_code?: string; secret?: string } } | null;
type MfaFactors = { totp?: Array<{ id: string; status?: string }> } | null | undefined;

type AuthMfa = {
  enrollMfa: () => Promise<EnrollResult>;
  verifyMfa: (factorId: string, code: string) => Promise<unknown>;
  listMfaFactors: () => Promise<MfaFactors>;
  unenrollMfa: (factorId: string) => Promise<unknown>;
};

export type MfaEnrollment = {
  step: MfaStep;
  loading: boolean;
  qrCodeData: string | null;
  secretData: string | null;
  verifyCode: string;
  setVerifyCode: (code: string) => void;
  cancelSetup: () => void;
  enable: () => Promise<void>;
  verify: () => Promise<void>;
  disable: () => Promise<void>;
};

/** MFA (TOTP) enrollment state machine, extracted from the Security panel. */
export function useMfaEnrollment(): MfaEnrollment {
  const { enrollMfa, verifyMfa, listMfaFactors, unenrollMfa } = useAuth() as unknown as AuthMfa;
  const confirm = useConfirmDialog();
  const alertDialog = useAlertDialog();

  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<MfaStep>('initial');
  const [qrCodeData, setQrCodeData] = useState<string | null>(null);
  const [secretData, setSecretData] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [factorId, setFactorId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const checkMfa = async () => {
      try {
        const factors = await listMfaFactors();
        const activeTotp = factors?.totp?.find((f) => f.status === 'verified');
        if (activeTotp && !cancelled) {
          setStep('active');
          setFactorId(activeTotp.id);
        }
      } catch (err) {
        console.error('Failed to load MFA status', err);
      }
    };
    void checkMfa();
    return () => {
      cancelled = true;
    };
  }, [listMfaFactors]);

  const enable = useCallback(async () => {
    try {
      setLoading(true);
      const data = await enrollMfa();
      if (data?.totp) {
        setQrCodeData(data.totp.qr_code ?? null);
        setSecretData(data.totp.secret ?? null);
        setFactorId(data.id ?? null);
        setStep('setup');
      }
    } catch (err) {
      alertDialog({
        title: '2FA enrollment failed',
        message: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [enrollMfa, alertDialog]);

  const verify = useCallback(async () => {
    if (!factorId) return;
    try {
      setLoading(true);
      await verifyMfa(factorId, verifyCode);
      setStep('active');
      setVerifyCode('');
    } catch (err) {
      alertDialog({
        title: 'Verification failed',
        message: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [factorId, verifyCode, verifyMfa, alertDialog]);

  const disable = useCallback(async () => {
    const confirmed = await confirm({
      title: 'Disable 2FA?',
      message: 'Disable 2FA for this account? This will reduce your account security.',
      confirmLabel: 'Disable 2FA',
      cancelLabel: 'Keep enabled',
      variant: 'warning',
    });
    if (!confirmed) return;
    try {
      setLoading(true);
      if (factorId) await unenrollMfa(factorId);
      setStep('initial');
      setFactorId(null);
      setQrCodeData(null);
      setSecretData(null);
    } catch (err) {
      alertDialog({
        title: 'Could not disable 2FA',
        message: (err as Error).message,
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [confirm, factorId, unenrollMfa, alertDialog]);

  const cancelSetup = useCallback(() => setStep('initial'), []);

  return {
    step,
    loading,
    qrCodeData,
    secretData,
    verifyCode,
    setVerifyCode,
    cancelSetup,
    enable,
    verify,
    disable,
  };
}
