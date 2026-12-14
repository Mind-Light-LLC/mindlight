import { useEffect, useRef, useState } from 'react';
import { validateImageFile } from '@lib/uploadGuard';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { useToast } from '@components/ui/Toast';

import {
  EMPTY_EVENT_DATA,
  buildEventSubmitPayload,
  matchEventKindId,
  missingEventDraftFields,
  normalizeInitialEventData,
} from './eventCreatorModel';

export type { InitialEventData } from './eventCreatorModel';

export const useEventCreatorLogic = (onSubmit, onImageUpload, initialData) => {
  const alertDialog = useAlertDialog();
  // The receipt door (DR-007), handed to the upload guard.
  const toast = useToast();
  const [eventData, setEventData] = useState(EMPTY_EVENT_DATA);
  const [activeFeatures, setActiveFeatures] = useState([]);
  /** Which event-kind chip is lit. Also written onto event_metadata.kind on submit. */
  const [kindId, setKindId] = useState(null);
  /**
   * Admission tiers, held here rather than in eventData because they become
   * rows in their own table AFTER the event exists and has an id.
   */
  const [ticketTypes, setTicketTypes] = useState([]);
  const [step, setStep] = useState(1);
  const fileInputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  /** Surfaced when a cover image could not be stored, instead of failing silently. */
  const [imageUploadError, setImageUploadError] = useState(null);

  useEffect(() => {
    if (!initialData || typeof initialData !== 'object') {
      setEventData(EMPTY_EVENT_DATA);
      setActiveFeatures([]);
      setKindId(null);
      setTicketTypes([]);
      setStep(1);
      return;
    }

    setEventData(normalizeInitialEventData(initialData));

    // Light the matching kind chip so a Phil draft opens looking like a choice
    // the organizer already made, rather than an untouched form that happens to
    // have values in it. Matched by id or by label, case-insensitively, because
    // Phil reports "Gala" as readily as "gala".
    setKindId(matchEventKindId(initialData.kind ?? initialData.event_kind));

    const meta = initialData.event_metadata;
    const fd = meta?.feature_data;
    const inferredFeatures = Array.isArray(meta?.features) ? [...meta.features] : [];
    if (fd?.parking && !inferredFeatures.includes('parking')) {
      inferredFeatures.push('parking');
    }
    setActiveFeatures(inferredFeatures);
    setStep(1);
  }, [initialData]);

  const updateField = (field, value) => {
    setEventData((prev) => ({ ...prev, [field]: value }));
  };

  const toggleFeature = (featureId) => {
    setActiveFeatures((prev) =>
      prev.includes(featureId) ? prev.filter((f) => f !== featureId) : [...prev, featureId],
    );
  };

  /**
   * Apply an event kind: seed the title, description, cover, theme, and
   * admission model in one tap.
   *
   * Seeding never overwrites something the organizer already typed. A person who
   * names their event and then browses the kind chips should not watch their
   * title get replaced, so each field is only filled when it is still empty.
   */
  const applyKind = (kind) => {
    setKindId(kind.id);
    setEventData((prev) => ({
      ...prev,
      title: prev.title?.trim() ? prev.title : kind.suggestedTitle,
      description: prev.description?.trim() ? prev.description : kind.suggestedDescription,
      event_theme: kind.theme,
      event_type: prev.ticket_price ? prev.event_type : kind.defaultEventType,
      // The stock cover only fills an empty slot; an uploaded photo always wins.
      header_image_url: prev.header_image_url ? prev.header_image_url : kind.cover,
    }));
  };

  const missing = missingEventDraftFields(eventData);
  const canSubmit = missing.length === 0;

  const handleSubmit = () => {
    const errors = missingEventDraftFields(eventData);
    if (errors.length > 0) {
      alertDialog({
        title: 'Almost there',
        message: errors.join('\n'),
        variant: 'warning',
      });
      setStep(1);
      return;
    }
    onSubmit(
      buildEventSubmitPayload({
        eventData,
        kindId,
        ticketTypes,
        activeFeatures,
      }),
    );
  };

  const handleImageUpload = async (file) => {
    if (!file) return;
    const { valid } = validateImageFile(file, { toast });
    if (!valid) return;

    // Show the picked image immediately. This value is a preview only, and the
    // submit guard above refuses to persist a data: URL.
    const reader = new FileReader();
    reader.onload = (e) => updateField('header_image_url', e.target.result);
    reader.readAsDataURL(file);

    if (!onImageUpload) {
      setImageUploadError('Cover images cannot be saved from here yet.');
      return;
    }

    setImageUploadError(null);
    const url = await onImageUpload(file);
    if (url) {
      updateField('header_image_url', url);
      return;
    }
    // The upload failed. Clear the preview rather than leaving a picture on
    // screen that will not be there after saving.
    updateField('header_image_url', '');
    setImageUploadError('That cover image could not be uploaded. The event will save without it.');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith('image/')) handleImageUpload(file);
  };

  // A saved image from the org's library. Already stored and publicly
  // fetchable, so there is nothing to upload and no error state to enter.
  const handleLibrarySelect = (url) => {
    if (!url) return;
    setImageUploadError(null);
    updateField('header_image_url', url);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  };

  return {
    imageUploadError,
    eventData,
    activeFeatures,
    kindId,
    applyKind,
    ticketTypes,
    setTicketTypes,
    missing,
    canSubmit,
    step,
    setStep,
    fileInputRef,
    dragOver,
    setDragOver,
    updateField,
    toggleFeature,
    handleSubmit,
    handleImageUpload,
    handleLibrarySelect,
    handleDrop,
    formatDate,
    formatTime,
  };
};
