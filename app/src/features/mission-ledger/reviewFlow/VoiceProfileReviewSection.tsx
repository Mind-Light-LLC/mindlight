import React from 'react';

import { MlGlassPanel } from '@components/ui';

import type { MissionLedgerVoiceProfile } from '../fixtures/missionLedgerFixture';
import type { MissionLedgerViewerRole } from '../MissionLedgerView';
import { ReviewDecisionBadge, ReviewRowControls } from './ReviewRowControls';
import { SourceAttributionBadge } from './SourceAttributionBadge';
import type { VoiceProfileEditPatch, VoiceProfileReviewState } from './reviewFlowTypes';
import {
  discardedRowStyle,
  inputStyle,
  rowFrameStyle,
  rowHeaderStyle,
  rowMetaStyle,
  sectionBodyStyle,
  sectionEmptyStyle,
  sectionHeaderRowStyle,
  sectionHeadingStyle,
  sectionStyle,
  textareaStyle,
} from './reviewFlowStyles';

export interface VoiceProfileReviewSectionProps {
  voiceProfile: MissionLedgerVoiceProfile | null;
  state: VoiceProfileReviewState | null;
  viewerRole: MissionLedgerViewerRole;
  onDecision: (decision: 'kept' | 'edited' | 'discarded') => void;
  onEdit: (patch: VoiceProfileEditPatch) => void;
  disabled?: boolean;
}

function csvFromList(value: string[]): string {
  return value.join(', ');
}

function listFromCsv(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function linesFromTextarea(value: string): string[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function VoiceProfileReviewSection({
  voiceProfile,
  state,
  viewerRole,
  onDecision,
  onEdit,
  disabled = false,
}: VoiceProfileReviewSectionProps) {
  if (viewerRole === 'volunteer') {
    return (
      <MlGlassPanel as="section" data-testid="review-section-voice" style={sectionStyle}>
        <p style={sectionHeadingStyle}>Voice profile</p>
        <p style={sectionEmptyStyle}>
          The voice profile is admin-only. An admin reviews tone, do, and don&apos;t examples during
          bootstrap before any other role can see them.
        </p>
      </MlGlassPanel>
    );
  }

  if (!voiceProfile || !state) {
    return (
      <MlGlassPanel as="section" data-testid="review-section-voice" style={sectionStyle}>
        <p style={sectionHeadingStyle}>Voice profile</p>
        <p style={sectionEmptyStyle}>
          Phil has not drafted a voice profile yet. Once the bootstrapper finishes you can review
          the suggested tone and examples.
        </p>
      </MlGlassPanel>
    );
  }

  const editing = state.decision === 'edited';
  const discarded = state.decision === 'discarded';
  const patch: VoiceProfileEditPatch = state.editPatch ?? {
    toneDescriptors: voiceProfile.toneDescriptors,
    doExamples: voiceProfile.doExamples,
    dontExamples: voiceProfile.dontExamples,
  };

  return (
    <MlGlassPanel as="section" data-testid="review-section-voice" style={sectionStyle}>
      <div style={sectionHeaderRowStyle}>
        <p style={sectionHeadingStyle}>Voice profile</p>
        <ReviewDecisionBadge decision={state.decision} />
      </div>
      <div
        style={{ ...rowFrameStyle, ...(discarded ? discardedRowStyle : null) }}
        data-testid="review-row-voice"
      >
        <div style={rowHeaderStyle}>
          <div style={rowMetaStyle}>
            <SourceAttributionBadge attribution={voiceProfile.attribution} layout="expanded" />
          </div>
          <ReviewRowControls
            decision={state.decision}
            disabled={disabled}
            rowKey="voice"
            onKeep={() => onDecision('kept')}
            onEdit={() => onDecision('edited')}
            onDiscard={() => onDecision('discarded')}
          />
        </div>
        {editing ? (
          <>
            <label style={sectionHeadingStyle} htmlFor="voice-tone-input">
              Tone descriptors (comma-separated)
            </label>
            <input
              id="voice-tone-input"
              data-testid="voice-tone-input"
              type="text"
              value={csvFromList(patch.toneDescriptors)}
              disabled={disabled}
              onChange={(e) => onEdit({ ...patch, toneDescriptors: listFromCsv(e.target.value) })}
              style={inputStyle}
            />
            <label style={sectionHeadingStyle} htmlFor="voice-do-input">
              Do (one per line)
            </label>
            <textarea
              id="voice-do-input"
              data-testid="voice-do-input"
              value={patch.doExamples.join('\n')}
              disabled={disabled}
              onChange={(e) => onEdit({ ...patch, doExamples: linesFromTextarea(e.target.value) })}
              style={textareaStyle}
            />
            <label style={sectionHeadingStyle} htmlFor="voice-dont-input">
              Don&apos;t (one per line)
            </label>
            <textarea
              id="voice-dont-input"
              data-testid="voice-dont-input"
              value={patch.dontExamples.join('\n')}
              disabled={disabled}
              onChange={(e) =>
                onEdit({ ...patch, dontExamples: linesFromTextarea(e.target.value) })
              }
              style={textareaStyle}
            />
          </>
        ) : (
          <>
            {voiceProfile.toneDescriptors.length > 0 ? (
              <p style={sectionBodyStyle}>
                <span style={{ ...sectionHeadingStyle, marginRight: '0.4rem' }}>Tone:</span>
                {voiceProfile.toneDescriptors.join(', ')}
              </p>
            ) : null}
            {voiceProfile.doExamples.length > 0 ? (
              <div>
                <p style={sectionHeadingStyle}>Do</p>
                <ul style={{ paddingLeft: '1.1rem', margin: 0 }}>
                  {voiceProfile.doExamples.map((line, i) => (
                    <li key={`do-${i}`} style={sectionBodyStyle}>
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {voiceProfile.dontExamples.length > 0 ? (
              <div>
                <p style={sectionHeadingStyle}>Don&apos;t</p>
                <ul style={{ paddingLeft: '1.1rem', margin: 0 }}>
                  {voiceProfile.dontExamples.map((line, i) => (
                    <li key={`dont-${i}`} style={sectionBodyStyle}>
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>
    </MlGlassPanel>
  );
}
