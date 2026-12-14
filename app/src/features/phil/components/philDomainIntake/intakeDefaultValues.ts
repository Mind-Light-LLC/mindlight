import type { PhilIntakeFormFieldV1 } from '../../types';

function sliderTriple(f: PhilIntakeFormFieldV1): { min: number; max: number; step: number } {
  const min = typeof f.sliderMin === 'number' && Number.isFinite(f.sliderMin) ? f.sliderMin : 0;
  const maxRaw =
    typeof f.sliderMax === 'number' && Number.isFinite(f.sliderMax) ? f.sliderMax : 250000;
  const max = Math.max(maxRaw, min + 1000);
  const stepRaw =
    typeof f.sliderStep === 'number' && Number.isFinite(f.sliderStep) && f.sliderStep > 0
      ? f.sliderStep
      : 5000;
  return { min, max, step: stepRaw };
}

/** Default numeric string for a currency_slider when the model omitted `value`. */
export function defaultCurrencySliderValueString(f: PhilIntakeFormFieldV1): string {
  const { min, max, step } = sliderTriple(f);
  const stepsCount = Math.max(1, Math.round((max - min) / step));
  const midIdx = Math.floor(stepsCount / 2);
  const amt = Math.min(max, min + midIdx * step);
  return String(amt);
}

export function initialIntakeFieldValues(fields: PhilIntakeFormFieldV1[]): Record<string, string> {
  const m: Record<string, string> = {};
  for (const f of fields) {
    const k = f.kind ?? 'text';
    if (k === 'currency_slider' && !(f.value && String(f.value).trim())) {
      m[f.id] = defaultCurrencySliderValueString(f);
    } else {
      m[f.id] = f.value ?? '';
    }
  }
  return m;
}
