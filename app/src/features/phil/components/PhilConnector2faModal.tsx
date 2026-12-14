import React, { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { Modal } from '@components/ui/Modal';
import stencil from './philConnectorStencil.module.css';

export interface PhilConnector2faModalProps {
  isOpen: boolean;
  providerName: string;
  onClose: () => void;
  onSubmitCode: (code: string) => void | Promise<void>;
}

const CODE_RE = /^\d{6}$/;

export function PhilConnector2faModal(
  props: PhilConnector2faModalProps,
): React.ReactElement | null {
  const { isOpen, providerName, onClose, onSubmitCode } = props;
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  if (!isOpen) return null;

  const valid = CODE_RE.test(code);
  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    try {
      await onSubmitCode(code);
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose} size="sm" aria-label={`${providerName} verification code`}>
      <form
        data-testid="phil-connector-2fa-modal"
        className={stencil.modalShell}
        onSubmit={(e) => void submit(e)}
      >
        <div className={stencil.modalHeader}>
          <div className={stencil.cardMeta}>
            <h2 className={stencil.modalTitle}>{providerName} needs a verification code</h2>
            <span className={stencil.modalSub}>
              <ShieldCheck size={12} /> Two-factor verification
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className={stencil.closeBtn}
          >
            <X size={18} />
          </button>
        </div>

        <div className={stencil.modalBody}>
          <input
            data-testid="phil-connector-2fa-input"
            aria-label="6-digit verification code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            className={stencil.input}
            style={{ fontSize: '1.05rem', letterSpacing: '0.28em' }}
          />
        </div>

        <div className={stencil.modalFooter}>
          <div className={stencil.footerBtns}>
            <button
              type="button"
              onClick={onClose}
              data-testid="phil-connector-2fa-cancel"
              className={stencil.secondaryBtn}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!valid || busy}
              data-testid="phil-connector-2fa-submit"
              className={stencil.primaryBtn}
            >
              Submit Code &amp; Resume Sync
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
