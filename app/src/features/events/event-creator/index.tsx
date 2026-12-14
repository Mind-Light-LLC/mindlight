/**
 * The event composer: 3-stage blueprint flow matching Campaigns.
 *
 * Stage 1 (`intent`): "What type of event are you having?" + reusable previous
 * events (Mind Light + Eventbrite / Luma / Givebutter / Meetup import) + Org
 * Understanding context card.
 * Stage 2 (`drafting`): Live Phil drafting panel reading org mission, recent
 * meeting notes, season, and prior events.
 * Stage 3 (`compose`): Full editable event composer with Live Preview card.
 */
import React from 'react';

import { impactApi } from '@api';
import { GlassSheet, creatorSheetStyle, CREATOR_SHEET_NARROW_QUERY } from '@components/ui/glass';
import { ImageLibraryPicker } from '@features/files';

import { EVENT_WORKSPACE_TOKENS as T, EVENTS_ROOT_PROPS } from '../theme/workspaceTokens';
import type { Json } from '@/types/supabase';

import layout from './composer/composerLayout.module.css';
import { ComposerHeader } from './composer/ComposerHeader';
import { CoverField } from './composer/CoverField';
import { WhenField } from './composer/WhenField';
import { WhereField } from './composer/WhereField';
import { AdmissionField } from './composer/AdmissionField';
import { DetailsField } from './composer/DetailsField';
import { TicketTypesField } from './composer/TicketTypesField';
import { Section, TextField } from './composer/ComposerPrimitives';
import { EventIntentGate } from './composer/EventIntentGate';
import {
  EventComposeToolbar,
  EventDraftingPanel,
  EventOrgSummaryCard,
} from './composer/EventDraftingPanel';
import {
  buildOrgGroundedEventFallback,
  EVENT_INTENT_CHOICES,
  suggestNextDateFromPast,
  type EventIntentChoiceId,
  type PastEventItem,
} from './composer/eventOrgDraft';
import { LivePreviewCard } from './components/LivePreviewCard';
import { useEventCreatorLogic } from './hooks/useEventCreatorLogic';
import type { InitialEventData } from './hooks/useEventCreatorLogic';
import { useEventOrgContext } from './hooks/useEventOrgContext';

export interface EventCreatorSubmitData {
  kind?: string | null;
  title: string;
  event_date: string;
  is_virtual: boolean;
  location: string;
  venue: string;
  latitude: number | null;
  longitude: number | null;
  description: string;
  header_image_url: string;
  max_capacity: string;
  event_type: string;
  ticket_price: string;
  virtual_link: string;
  is_public: boolean;
  event_metadata: Json;
}

interface EventCreatorProps {
  onSubmit: (eventData: EventCreatorSubmitData) => void | Promise<void>;
  onCancel: () => void;
  nonprofit?: {
    id?: string | null;
    name?: string | null;
    country?: string | null;
    jurisdiction_code?: string | null;
  } | null;
  onImageUpload?: (file: File) => Promise<string | null>;
  initialData?: InitialEventData | null;
  mode?: string;
}

function useNarrowViewport(): boolean {
  const getMatch = (): boolean =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(CREATOR_SHEET_NARROW_QUERY).matches
      : false;
  const [narrow, setNarrow] = React.useState<boolean>(getMatch);
  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mql = window.matchMedia(CREATOR_SHEET_NARROW_QUERY);
    const handler = (): void => setNarrow(mql.matches);
    handler();
    mql.addEventListener?.('change', handler);
    return () => mql.removeEventListener?.('change', handler);
  }, []);
  return narrow;
}

const EventCreator = ({
  onSubmit,
  onCancel,
  nonprofit,
  onImageUpload,
  initialData = null,
}: EventCreatorProps) => {
  const {
    eventData,
    activeFeatures,
    kindId,
    applyKind,
    ticketTypes,
    setTicketTypes,
    missing,
    canSubmit,
    fileInputRef,
    imageUploadError,
    updateField,
    toggleFeature,
    handleSubmit,
    handleImageUpload,
    handleLibrarySelect,
    formatDate,
    formatTime,
  } = useEventCreatorLogic(onSubmit, onImageUpload, initialData);

  const narrow = useNarrowViewport();
  const [stage, setStage] = React.useState<'intent' | 'drafting' | 'compose'>(() =>
    initialData ? 'compose' : 'intent',
  );
  const [eventChoice, setEventChoice] = React.useState<EventIntentChoiceId>('fundraiser_gala');
  const [eventProvenance, setEventProvenance] = React.useState<string | null>(null);
  const [showLibrary, setShowLibrary] = React.useState(false);
  const { pastEvents, loadingPastEvents, orgContext } = useEventOrgContext(
    nonprofit?.id,
    nonprofit?.name,
  );

  const handleDraftEventWithPhil = async (): Promise<void> => {
    setStage('drafting');
    const choiceMeta =
      EVENT_INTENT_CHOICES.find((c) => c.id === eventChoice) ?? EVENT_INTENT_CHOICES[0];
    const fallback = buildOrgGroundedEventFallback(eventChoice, orgContext);

    let appliedFromLive = false;
    if (nonprofit?.id) {
      try {
        const res = await impactApi.requestBlueprintDraft({
          nonprofitId: nonprofit.id,
          mode: eventChoice === 'fundraiser_gala' ? 'fundraising' : 'goal',
          campaignType: 'event',
        });
        const d = res?.draft as Record<string, unknown> | null | undefined;
        if (res?.ok && d && typeof d.name === 'string' && d.name.trim()) {
          applyKind(choiceMeta.defaultKind);
          updateField('title', d.name.trim());
          if (typeof d.impactStatement === 'string' && d.impactStatement.trim()) {
            updateField('description', d.impactStatement.trim());
          }
          updateField('event_type', fallback.eventType);
          if (typeof d.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.startDate)) {
            updateField('event_date', d.startDate);
          }
          setEventProvenance(
            typeof d.draftProvenance === 'string' && d.draftProvenance.trim()
              ? d.draftProvenance.trim()
              : fallback.provenance,
          );
          appliedFromLive = true;
        }
      } catch {
        // Fall through cleanly to org-grounded fallback.
      }
    }

    if (!appliedFromLive) {
      applyKind(fallback.kind);
      updateField('title', fallback.title);
      updateField('description', fallback.description);
      updateField('event_type', fallback.eventType);
      updateField('max_capacity', fallback.maxCapacity);
      setEventProvenance(fallback.provenance);
    }

    setStage('compose');
  };

  const handleSeedFromPast = (past: PastEventItem): void => {
    updateField('title', past.title);
    updateField('description', past.description);
    updateField('location', past.location);
    updateField('event_date', suggestNextDateFromPast(past.eventDate));
    updateField('event_type', past.eventType || 'free');
    if (past.ticketPrice) updateField('ticket_price', past.ticketPrice);
    if (past.maxCapacity) updateField('max_capacity', past.maxCapacity);
    if (past.headerImageUrl) updateField('header_image_url', past.headerImageUrl);
    updateField('is_virtual', past.isVirtual);
    if (past.virtualLink) updateField('virtual_link', past.virtualLink);
    setEventProvenance(
      `Seeded from previous event "${past.title}" (date bumped forward, RSVPs reset to 0).`,
    );
    setStage('compose');
  };

  const handleStartBlank = (): void => {
    const choiceMeta =
      EVENT_INTENT_CHOICES.find((c) => c.id === eventChoice) ?? EVENT_INTENT_CHOICES[0];
    applyKind(choiceMeta.defaultKind);
    setEventProvenance(null);
    setStage('compose');
  };

  const handleConnectPlatform = (platformId: string, organizerUrl: string): void => {
    if (!nonprofit?.id) return;
    void impactApi.ingestMeetingNotes({
      nonprofitId: nonprofit.id,
      title: `Connected ${platformId} event history`,
      sourceTool: 'manual',
      content: `Organization linked ${platformId} organizer page (${organizerUrl}) to import previous events into Mind Light.`,
    });
  };

  return (
    <GlassSheet
      open
      onClose={onCancel}
      aria-label="New event"
      side={narrow ? 'bottom' : 'right'}
      data-testid="event-composer-sheet"
      style={{
        ...creatorSheetStyle(narrow),
        background: 'var(--ml-color-bg-app)',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
      }}
    >
      <div
        {...EVENTS_ROOT_PROPS}
        style={{
          background: T.bgApp,
          height: '100%',
          overflowY: 'auto',
          overflowX: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <ComposerHeader
          onCancel={onCancel}
          orgName={orgContext.orgName}
          onSubmit={handleSubmit}
          canSubmit={stage === 'compose' && canSubmit}
          missing={stage === 'compose' ? missing : []}
        />

        <div className={layout.body}>
          {stage === 'intent' ? (
            <div className={layout.grid}>
              <div className={layout.form}>
                <EventIntentGate
                  orgName={orgContext.orgName}
                  accent={T.accent}
                  selectedChoice={eventChoice}
                  pastEvents={pastEvents}
                  loadingPastEvents={loadingPastEvents}
                  onSelectChoice={setEventChoice}
                  onDraftWithPhil={() => {
                    void handleDraftEventWithPhil();
                  }}
                  onStartBlank={handleStartBlank}
                  onSeedFromPast={handleSeedFromPast}
                  onConnectPlatform={handleConnectPlatform}
                />
              </div>
              <EventOrgSummaryCard
                orgContext={orgContext}
                pastEventCount={pastEvents.length}
                accent={T.accent}
              />
            </div>
          ) : stage === 'drafting' ? (
            <div style={{ maxWidth: 680, margin: '12px auto' }}>
              <EventDraftingPanel
                orgContext={orgContext}
                pastEventCount={pastEvents.length}
                accent={T.accent}
              />
            </div>
          ) : (
            <div className={layout.grid}>
              <div className={layout.form}>
                {!initialData ? (
                  <EventComposeToolbar
                    accent={T.accent}
                    provenance={eventProvenance}
                    onChangeType={() => setStage('intent')}
                    onRedraft={() => {
                      void handleDraftEventWithPhil();
                    }}
                  />
                ) : null}

                <CoverField
                  kindId={kindId}
                  headerImageUrl={eventData.header_image_url}
                  onPickKind={applyKind}
                  onClearImage={() => updateField('header_image_url', '')}
                  fileInputRef={fileInputRef}
                  onFileSelected={handleImageUpload}
                  uploadError={imageUploadError}
                  onOpenLibrary={nonprofit?.id ? () => setShowLibrary(true) : undefined}
                />

                <Section label="Name it">
                  <TextField
                    label="Event name"
                    value={eventData.title}
                    onChange={(v) => updateField('title', v)}
                    placeholder="Community Gathering"
                  />
                </Section>

                <WhenField
                  eventDate={eventData.event_date}
                  startTime={eventData.start_time}
                  endTime={eventData.end_time}
                  onUpdate={updateField}
                />

                <WhereField
                  isVirtual={eventData.is_virtual}
                  location={eventData.location}
                  virtualLink={eventData.virtual_link}
                  latitude={eventData.latitude}
                  longitude={eventData.longitude}
                  onUpdate={updateField}
                />

                <AdmissionField
                  eventType={eventData.event_type}
                  ticketPrice={eventData.ticket_price}
                  maxCapacity={eventData.max_capacity}
                  isPublic={eventData.is_public}
                  onUpdate={updateField}
                />

                {eventData.event_type !== 'free' ? (
                  <TicketTypesField
                    ticketTypes={ticketTypes}
                    onChange={setTicketTypes}
                    org={nonprofit}
                  />
                ) : null}

                <Section label="Say more" hint="Optional">
                  <TextField
                    label="Description"
                    value={eventData.description}
                    onChange={(v) => updateField('description', v)}
                    placeholder="What should guests know before they come?"
                    multiline
                  />
                </Section>

                <DetailsField
                  activeFeatures={activeFeatures}
                  eventData={eventData}
                  onToggleFeature={toggleFeature}
                  onUpdate={updateField}
                />
              </div>

              <div
                className={layout.preview}
                style={{
                  background: T.bgSurface,
                  border: `1px solid ${T.borderSubtle}`,
                  boxShadow: T.shadowSoft,
                }}
              >
                <LivePreviewCard
                  eventData={eventData}
                  activeFeatures={activeFeatures}
                  nonprofit={nonprofit}
                  formatDate={formatDate}
                  formatTime={formatTime}
                />
              </div>
            </div>
          )}
        </div>
      </div>
      {showLibrary && nonprofit?.id ? (
        <ImageLibraryPicker
          nonprofitId={nonprofit.id}
          uploadSource="event_header"
          uploadDiscipline="events"
          requirePublic
          onSelect={(image) => {
            handleLibrarySelect(image.storedUrl ?? image.url);
            setShowLibrary(false);
          }}
          onClose={() => setShowLibrary(false)}
        />
      ) : null}
    </GlassSheet>
  );
};

export default EventCreator;
