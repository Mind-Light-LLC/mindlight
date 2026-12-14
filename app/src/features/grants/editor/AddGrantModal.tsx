import React, { useState, useCallback } from 'react';
import { Wand2 } from 'lucide-react';
import { grantsApi } from '@api';
import Modal from '@components/ui/Modal';

import { AddGrantModalBody } from './add-grant-modal/AddGrantModalBody';

/* ═══════════════════════════════════════════════════════════════════════════
 *  ADD GRANT MODAL — two ways in
 *  1. Paste a NOFO URL  -> saves the link so the opportunity is tracked
 *  2. Upload a NOFO PDF -> handed to the shared intake via `onPdfPicked`
 *
 *  THE PDF PATH NO LONGER OWNS AN INTAKE. It used to open
 *  `GrantRfpIntakeWizard`, which parsed the document and then showed four
 *  read-only summary steps. Parsing created the opportunity and the application
 *  row, so a grant appeared on the board looking finished, while the scaffold,
 *  eligibility, requirements, decisions and audit steps that the empty-state
 *  dropzone ran never ran here at all. Its last button said "Continue to
 *  workspace" and closed the modal onto the board. Both doors now feed one
 *  intake; see `useNofoIntakeRun`.
 * ═══════════════════════════════════════════════════════════════════════════ */

type NonprofitMinimal = { id?: string | null };

type AddGrantModalProps = {
  isOpen: boolean;
  onClose: () => void;
  nonprofit?: NonprofitMinimal | null;
  onSuccess?: (grant: Record<string, unknown>) => void;
  /**
   * A NOFO or RFP PDF the person chose. The OWNER of the intake takes it from
   * here; this modal neither parses nor narrates it.
   */
  onPdfPicked?: (file: File) => void;
};

const AddGrantModal = ({
  isOpen,
  onClose,
  onSuccess,
  nonprofit,
  onPdfPicked,
}: AddGrantModalProps) => {
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const resetState = useCallback(() => {
    setImportUrl('');
    setImporting(false);
    setImportSuccess(false);
    setError(null);
    setDragOver(false);
  }, []);

  const handleClose = () => {
    resetState();
    onClose();
  };

  // ─── URL Import ──────────────────────────────────────────────────
  const handleImportFromUrl = async () => {
    if (!importUrl.trim()) return;

    setImporting(true);
    setError(null);
    setImportSuccess(false);

    try {
      const url = new URL(importUrl);

      // Nothing here reads the page. This saves the link so the opportunity is
      // tracked and can be filled in later, either by hand or by uploading the
      // NOFO PDF, which is the path that actually extracts the terms. Do not
      // reintroduce guessed funders, derived titles, or a match score: every
      // field written here has to be something the user can see is true.
      const grantData = {
        funder_name: url.hostname.replace(/^www\./, ''),
        title: 'Saved link, details not filled in yet',
        url: importUrl,
        source_type: 'user_submitted',
        submitted_by_nonprofit_id: nonprofit?.id,
        posted_date: new Date().toISOString(),
      };

      const { data, error: insertError } = await grantsApi.createOpportunity(grantData);
      if (insertError) throw insertError;

      // Auto-save to workspace. No match_score: the link has not been read, so
      // there is nothing to score it against.
      if (data && nonprofit?.id) {
        await grantsApi.upsertApplication(
          {
            nonprofit_id: nonprofit.id,
            grant_opportunity_id: data.id,
            status: 'saved',
          },
          'nonprofit_id,grant_opportunity_id',
        );
      }

      setImportSuccess(true);
      setTimeout(() => {
        onSuccess?.(data);
        handleClose();
      }, 1200);
    } catch (err) {
      console.error('URL import error:', err);
      setError('Could not import from that URL. Please check the link and try again.');
    } finally {
      setImporting(false);
    }
  };

  // ─── NOFO PDF: validated here, read by the shared intake ───────────
  const handlePdfPick = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (file.type !== 'application/pdf' && !file.name?.toLowerCase().endsWith('.pdf')) {
        setError('Please upload a PDF file.');
        return;
      }
      if (!nonprofit?.id) {
        setError('Select an organization before uploading a NOFO.');
        return;
      }
      setError(null);
      onPdfPicked?.(file);
    },
    [nonprofit?.id, onPdfPicked],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer?.files?.[0];
      handlePdfPick(file);
    },
    [handlePdfPick],
  );

  if (!isOpen) return null;

  return (
    <Modal isOpen onClose={handleClose} size="md">
      <Modal.Header
        icon={Wand2}
        title="Add a Grant"
        subtitle="Save a link to track it, or upload the NOFO and Phil reads it"
        onClose={handleClose}
      />
      <Modal.Body padding="none">
        <AddGrantModalBody
          error={error}
          importUrl={importUrl}
          setImportUrl={setImportUrl}
          importing={importing}
          importSuccess={importSuccess}
          handleImportFromUrl={handleImportFromUrl}
          nonprofit={nonprofit}
          dragOver={dragOver}
          setDragOver={setDragOver}
          handleDrop={handleDrop}
          handlePdfPick={handlePdfPick}
        />
      </Modal.Body>
    </Modal>
  );
};

export default AddGrantModal;
