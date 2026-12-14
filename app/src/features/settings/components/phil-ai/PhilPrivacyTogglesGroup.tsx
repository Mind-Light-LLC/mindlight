import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PHIL_PLAIN_MODE_ENABLED,
  DEFAULT_PHIL_QUALITY_REVIEW_ENABLED,
  PHIL_TRAINING_CONSENT_FLAG,
  fetchPhilPlainMode,
  fetchPhilQualityReview,
  isDeploymentPlainModeLocked,
  savePhilPlainMode,
  savePhilQualityReview,
  savePhilTrainingConsent,
} from '@api';
import { listOrgFeatureFlags } from '@api/domains/orgFeatureFlags';
import { useToast } from '@components/ui/Toast';
import { SettingsCtaButton, SettingsToggle } from '../settingsUi';
import { SettingsGroup, SettingsRow } from '../../shell';

type PhilPrivacyTogglesGroupProps = {
  nonprofitId: string;
  canManage: boolean;
  onOpenHistory?: () => void;
};

/**
 * Workspace-level AI governance switches, backed by `nonprofits.team_settings`
 * (`philPlainMode`, `philQualityReview`) and `org_feature_flags` (`phil.training_consent`).
 *
 * Readable by every active seat; editable only by organization administrators.
 */
export const PhilPrivacyTogglesGroup: React.FC<PhilPrivacyTogglesGroupProps> = ({
  nonprofitId,
  canManage,
  onOpenHistory,
}) => {
  const toast = useToast();
  const deploymentLockedPlain = isDeploymentPlainModeLocked();
  const [plainMode, setPlainMode] = useState<boolean>(
    deploymentLockedPlain || DEFAULT_PHIL_PLAIN_MODE_ENABLED,
  );
  const [plainLoaded, setPlainLoaded] = useState(deploymentLockedPlain);
  const [plainSaving, setPlainSaving] = useState(false);
  const savedPlainRef = useRef<boolean>(deploymentLockedPlain || DEFAULT_PHIL_PLAIN_MODE_ENABLED);

  const [qualityReview, setQualityReview] = useState<boolean>(DEFAULT_PHIL_QUALITY_REVIEW_ENABLED);
  const [qualityLoaded, setQualityLoaded] = useState(false);
  const [qualitySaving, setQualitySaving] = useState(false);
  const savedQualityRef = useRef<boolean>(DEFAULT_PHIL_QUALITY_REVIEW_ENABLED);

  const [trainingConsent, setTrainingConsent] = useState(false);
  const [trainingLoaded, setTrainingLoaded] = useState(false);
  const [trainingLoadError, setTrainingLoadError] = useState(false);
  const [trainingSaving, setTrainingSaving] = useState(false);
  const savedTrainingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setPlainLoaded(deploymentLockedPlain);
    setQualityLoaded(false);
    setTrainingLoaded(false);
    setTrainingLoadError(false);

    void (async () => {
      const [loadedPlain, loadedQuality, flagsRes] = await Promise.all([
        deploymentLockedPlain ? Promise.resolve(true) : fetchPhilPlainMode(nonprofitId),
        fetchPhilQualityReview(nonprofitId),
        listOrgFeatureFlags(nonprofitId),
      ]);
      if (cancelled) return;
      savedPlainRef.current = loadedPlain;
      setPlainMode(loadedPlain);
      setPlainLoaded(true);

      savedQualityRef.current = loadedQuality;
      setQualityReview(loadedQuality);
      setQualityLoaded(true);

      if (flagsRes.error) {
        setTrainingLoadError(true);
        setTrainingLoaded(true);
        return;
      }
      const match = flagsRes.data.find((row) => row.flag_key === PHIL_TRAINING_CONSENT_FLAG);
      const isTrainingOn = Boolean(match?.enabled);
      savedTrainingRef.current = isTrainingOn;
      setTrainingConsent(isTrainingOn);
      setTrainingLoaded(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [deploymentLockedPlain, nonprofitId]);

  const handleTogglePlainMode = useCallback(
    async (next: boolean) => {
      if (
        deploymentLockedPlain ||
        !canManage ||
        !plainLoaded ||
        plainSaving ||
        next === savedPlainRef.current
      ) {
        return;
      }
      const previous = savedPlainRef.current;
      setPlainMode(next);
      setPlainSaving(true);
      try {
        const saved = await savePhilPlainMode(nonprofitId, next);
        savedPlainRef.current = saved;
        setPlainMode(saved);
        toast.success(
          saved
            ? 'Plain Mode enabled. Phil AI is turned off while all governed tools stay active.'
            : 'Plain Mode turned off. Phil AI is available for this workspace.',
        );
      } catch {
        setPlainMode(previous);
        toast.error('Could not save Plain Mode. Change reverted.');
      } finally {
        setPlainSaving(false);
      }
    },
    [canManage, deploymentLockedPlain, nonprofitId, plainLoaded, plainSaving, toast],
  );

  const handleToggleQualityReview = useCallback(
    async (next: boolean) => {
      if (!canManage || !qualityLoaded || qualitySaving || next === savedQualityRef.current) return;
      const previous = savedQualityRef.current;
      setQualityReview(next);
      setQualitySaving(true);
      try {
        const saved = await savePhilQualityReview(nonprofitId, next);
        savedQualityRef.current = saved;
        setQualityReview(saved);
        toast.success(
          saved ? 'Quality review turned on.' : 'Quality review turned off for this workspace.',
        );
      } catch {
        setQualityReview(previous);
        toast.error('Could not save the quality review setting. Change reverted.');
      } finally {
        setQualitySaving(false);
      }
    },
    [canManage, nonprofitId, qualityLoaded, qualitySaving, toast],
  );

  const handleToggleTrainingConsent = useCallback(
    async (next: boolean) => {
      if (
        !canManage ||
        !trainingLoaded ||
        trainingLoadError ||
        trainingSaving ||
        next === savedTrainingRef.current
      ) {
        return;
      }
      const previous = savedTrainingRef.current;
      setTrainingConsent(next);
      setTrainingSaving(true);
      try {
        const saved = await savePhilTrainingConsent(nonprofitId, next);
        savedTrainingRef.current = saved.enabled;
        setTrainingConsent(saved.enabled);
        toast.success(
          saved.enabled
            ? 'Training consent turned on for this workspace.'
            : 'Training consent turned off. Collected preference rows for this workspace were removed.',
        );
      } catch {
        setTrainingConsent(previous);
        toast.error('Could not save training consent. The switch was not changed.');
      } finally {
        setTrainingSaving(false);
      }
    },
    [canManage, nonprofitId, toast, trainingLoadError, trainingLoaded, trainingSaving],
  );

  const adminNote = canManage ? '' : ' Only an administrator can change this.';

  return (
    <SettingsGroup title="Data and privacy">
      <SettingsRow
        first
        label="Plain Mode (disable Phil AI)"
        description={`Run this workspace with Phil AI turned off. Grants, restricted funds, CSV reconciliation, program intake, approvals, and document exports stay fully available.${deploymentLockedPlain ? ' Locked on by deployment configuration (PHIL_MODE=off).' : adminNote}`}
        control={
          <SettingsToggle
            checked={plainMode}
            onChange={(next) => void handleTogglePlainMode(next)}
            disabled={deploymentLockedPlain || !canManage || !plainLoaded || plainSaving}
            label="Plain Mode (disable Phil AI)"
          />
        }
      />
      <SettingsRow
        label="Phil quality review"
        description={`Allow automatic quality grading on a sample of Phil answers to spot accuracy gaps. Never used to train a model.${adminNote}`}
        control={
          <SettingsToggle
            checked={qualityReview}
            onChange={(next) => void handleToggleQualityReview(next)}
            disabled={!canManage || !qualityLoaded || qualitySaving}
            label="Phil quality review"
          />
        }
      />
      <SettingsRow
        label="Phil training consent"
        description={`Allow de-identified Phil prompts and human edits from this workspace to improve Phil. Off by default; turning it off deletes collected preference rows.${trainingLoadError ? ' Could not load current state.' : adminNote}`}
        control={
          <SettingsToggle
            checked={trainingConsent && !trainingLoadError}
            onChange={(next) => void handleToggleTrainingConsent(next)}
            disabled={!canManage || !trainingLoaded || trainingLoadError || trainingSaving}
            label="Phil training consent"
          />
        }
      />
      {canManage && onOpenHistory ? (
        <SettingsRow
          label="Phil History"
          description="Read every question this workspace asked Phil and the answer it gave."
          control={
            <SettingsCtaButton
              type="button"
              variant="secondary"
              size="compact"
              onClick={onOpenHistory}
            >
              Open Phil History
            </SettingsCtaButton>
          }
        />
      ) : null}
    </SettingsGroup>
  );
};
