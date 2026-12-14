import { neutralGlass } from '@styles/accentGlass';
import React from 'react';
import { Brain, ClipboardList, LayoutGrid, Settings2, Workflow } from 'lucide-react';
import Modal from '@components/ui/Modal';

export type PhilWorkspaceToolsSheetProps = {
  isOpen: boolean;
  onClose: () => void;
  onPickActivity: () => void;
  onPickDrafts: () => void;
  onPickMemory: () => void;
  onPickSettings: () => void;
  /** When false, Drafts row is hidden (e.g. no nonprofit). */
  showDrafts?: boolean;
};

const rowShell: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.85rem',
  width: '100%',
  padding: '0.85rem 1rem',
  borderRadius: '16px',
  border: '1px solid rgba(15, 23, 42, 0.08)',
  background: String(neutralGlass().background),
  cursor: 'pointer',
  textAlign: 'left',
  fontFamily: '"Manrope", sans-serif',
};

export function PhilWorkspaceToolsSheet({
  isOpen,
  onClose,
  onPickActivity,
  onPickDrafts,
  onPickMemory,
  onPickSettings,
  showDrafts = true,
}: PhilWorkspaceToolsSheetProps) {
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm">
      <Modal.Header
        title="Workspace tools"
        subtitle="Opens in a window you can close with the X, Escape, or a click outside"
        icon={LayoutGrid}
        onClose={onClose}
      />

      <Modal.Body>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          <button type="button" onClick={pick(onPickActivity)} style={rowShell}>
            <Workflow
              size={18}
              color="var(--ml-color-text-primary, #57534e)"
              style={{ marginTop: '2px', flexShrink: 0 }}
            />
            <span>
              <span
                style={{
                  display: 'block',
                  fontSize: '0.84rem',
                  fontWeight: 750,
                  color: 'var(--ml-color-text-primary, #1f2937)',
                }}
              >
                Activity log
              </span>
              <span
                style={{
                  display: 'block',
                  marginTop: '0.15rem',
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-primary, #64748b)',
                }}
              >
                Assistant runs, approvals, and audits for this workspace
              </span>
            </span>
          </button>

          {showDrafts ? (
            <button type="button" onClick={pick(onPickDrafts)} style={rowShell}>
              <ClipboardList
                size={18}
                color="var(--ml-color-text-primary, #57534e)"
                style={{ marginTop: '2px', flexShrink: 0 }}
              />
              <span>
                <span
                  style={{
                    display: 'block',
                    fontSize: '0.84rem',
                    fontWeight: 750,
                    color: 'var(--ml-color-text-primary, #1f2937)',
                  }}
                >
                  Drafts
                </span>
                <span
                  style={{
                    display: 'block',
                    marginTop: '0.15rem',
                    fontSize: '0.72rem',
                    color: 'var(--ml-color-text-primary, #64748b)',
                  }}
                >
                  Approval-queue items proposed by Phil
                </span>
              </span>
            </button>
          ) : null}

          <button type="button" onClick={pick(onPickMemory)} style={rowShell}>
            <Brain
              size={18}
              color="var(--ml-color-text-primary, #57534e)"
              style={{ marginTop: '2px', flexShrink: 0 }}
            />
            <span>
              <span
                style={{
                  display: 'block',
                  fontSize: '0.84rem',
                  fontWeight: 750,
                  color: 'var(--ml-color-text-primary, #1f2937)',
                }}
              >
                Memory
              </span>
              <span
                style={{
                  display: 'block',
                  marginTop: '0.15rem',
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-primary, #64748b)',
                }}
              >
                Layered memory, short-term context, and queue
              </span>
            </span>
          </button>

          <button type="button" onClick={pick(onPickSettings)} style={rowShell}>
            <Settings2
              size={18}
              color="var(--ml-color-text-primary, #57534e)"
              style={{ marginTop: '2px', flexShrink: 0 }}
            />
            <span>
              <span
                style={{
                  display: 'block',
                  fontSize: '0.84rem',
                  fontWeight: 750,
                  color: 'var(--ml-color-text-primary, #1f2937)',
                }}
              >
                Phil settings
              </span>
              <span
                style={{
                  display: 'block',
                  marginTop: '0.15rem',
                  fontSize: '0.72rem',
                  color: 'var(--ml-color-text-primary, #64748b)',
                }}
              >
                Style, memory toggles, and integrations
              </span>
            </span>
          </button>
        </div>
      </Modal.Body>
    </Modal>
  );
}
