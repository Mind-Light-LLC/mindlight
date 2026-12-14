import type { Aspiration, AspirationInsert } from '@api';

import { validateField } from './validation';

export interface AspirationFormState {
  title: string;
  description: string;
  metric: string;
  target_horizon: string;
  pillar_id: string;
}

export function emptyAspirationForm(): AspirationFormState {
  return {
    title: '',
    description: '',
    metric: '',
    target_horizon: '',
    pillar_id: '',
  };
}

export function aspirationToForm(aspiration: Aspiration): AspirationFormState {
  return {
    title: aspiration.title,
    description: aspiration.description ?? '',
    metric: aspiration.metric ?? '',
    target_horizon: aspiration.target_horizon ?? '',
    pillar_id: aspiration.pillar_id ?? '',
  };
}

export function validateAspirationForm(state: AspirationFormState): string | null {
  return (
    validateField(state.title, 'aspirationTitle', { required: true, label: 'Aspiration title' }) ??
    validateField(state.description, 'aspirationDescription', {
      label: 'Aspiration description',
    }) ??
    validateField(state.metric, 'aspirationMetric', { label: 'Metric' }) ??
    validateField(state.target_horizon, 'aspirationHorizon', { label: 'Target horizon' })
  );
}

export function buildAspirationPayload(
  state: AspirationFormState,
): Omit<AspirationInsert, 'nonprofit_id'> {
  return {
    title: state.title.trim(),
    description: state.description.trim() || null,
    metric: state.metric.trim() || null,
    target_horizon: state.target_horizon.trim() || null,
    pillar_id: state.pillar_id || null,
  };
}
