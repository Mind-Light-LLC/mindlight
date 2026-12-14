import { useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { FieldMappingStep } from './components/import-modal/FieldMappingStep';
import { FileUploadDropzone } from './components/import-modal/FileUploadDropzone';
import { GoogleSheetsPanel } from './components/import-modal/GoogleSheetsPanel';
import { ImportSuccess } from './components/import-modal/ImportSuccess';
import { ModeTabs } from './components/import-modal/ModeTabs';
import { ModalError } from './components/import-modal/ModalError';
import { useVolunteerImportModalController } from './components/import-modal/useVolunteerImportModalController';
import { VolunteerImportModalFrame } from './components/import-modal/VolunteerImportModalFrame';

interface VolunteerImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  nonprofitId: string;
  onImportComplete?: () => void;
}

/**
 * On the Modal contract since 2026-09-02 (D1.1b). The contract is composed
 * here, where `isOpen` and the controller's `handleClose` live, and the frame
 * receives the ref, the rung and the label id it needs to be the dialog:
 * portalled to `document.body`, layered on the `modal` rung, labelled by its
 * heading, focus trapped and restored, Escape closes the topmost overlay only
 * and runs the same reset as the close button. The card is untouched.
 */
const VolunteerImportModal = ({
  isOpen,
  onClose,
  nonprofitId,
  onImportComplete,
}: VolunteerImportModalProps) => {
  const controller = useVolunteerImportModalController({
    isOpen,
    nonprofitId,
    onClose,
    onImportComplete,
  });
  const dialogRef = useRef<HTMLDivElement>(null);
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, controller.handleClose, true);
  useFocusTrap(isOpen, dialogRef);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <VolunteerImportModalFrame
        onClose={controller.handleClose}
        dialogRef={dialogRef}
        zIndex={resolvedZIndex}
      >
        {!controller.data && !controller.result && (
          <ModeTabs
            importMode={controller.importMode}
            onSelect={(mode) => {
              controller.setImportMode(mode);
              controller.clearError();
            }}
          />
        )}

        {controller.importMode === 'csv' && !controller.data && !controller.result && (
          <FileUploadDropzone
            fileInputRef={controller.fileInputRef}
            onFileSelect={controller.handleFileSelect}
            parsing={controller.parsing}
          />
        )}

        {controller.importMode === 'google' && !controller.data && !controller.result && (
          <GoogleSheetsPanel
            googleConnected={controller.googleConnected}
            googleEmail={controller.googleEmail}
            googleFiles={controller.googleFiles}
            googleLoading={controller.googleLoading}
            onBrowseFiles={controller.handleBrowseGoogleFiles}
            onConnect={controller.handleConnectGoogle}
            onSelectFile={controller.handleSelectGoogleSheet}
            onUseFileUpload={() => controller.setImportMode('csv')}
          />
        )}

        {controller.data && !controller.result && (
          <FieldMappingStep
            data={controller.data}
            dataSource={controller.dataSource}
            error={controller.error}
            file={controller.file}
            headers={controller.headers}
            importing={controller.importing}
            mapping={controller.mapping}
            onImport={controller.handleImport}
            onMappingChange={controller.handleMappingChange}
            onReset={controller.reset}
            selectedSheet={controller.selectedSheet}
          />
        )}

        {controller.result && (
          <ImportSuccess count={controller.result.count} onClose={controller.handleClose} />
        )}
        {controller.error && !controller.data && <ModalError message={controller.error} />}
      </VolunteerImportModalFrame>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default VolunteerImportModal;
