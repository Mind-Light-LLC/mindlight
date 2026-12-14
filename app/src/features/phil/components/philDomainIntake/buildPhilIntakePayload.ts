import type { PhilIntakeFormV1 } from '../../types';

function parseLooseBoolean(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  return s === 'yes' || s === 'true' || s === '1' || s === 'y';
}

export function buildPhilIntakePayload(
  form: PhilIntakeFormV1,
  values: Record<string, string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of form.fields) {
    const raw = (values[f.id] ?? '').trim();
    const kind = f.kind ?? 'text';

    if (kind === 'currency_slider') {
      const n = parseFloat(raw.replace(/,/g, ''));
      out[f.id] = Number.isFinite(n) ? Math.round(n) : 0;
      continue;
    }

    // A money field whose id ends in `_cents` is typed in dollars ("123.45") and sent
    // as integer cents (12345), the unit the receiving tool and table use. Blank or
    // non-positive is left out, so the handler refuses it rather than saving 0.
    if (kind === 'currency' && f.id.endsWith('_cents')) {
      const n = parseFloat(raw.replace(/[$,\s]/g, ''));
      if (Number.isFinite(n) && n > 0) out[f.id] = Math.round(n * 100);
      continue;
    }

    if (kind === 'number') {
      const n = parseFloat(raw.replace(/,/g, ''));
      out[f.id] = Number.isFinite(n) ? n : 0;
      continue;
    }

    if (f.id === 'ticketed') {
      out.ticketed = raw ? parseLooseBoolean(raw) : false;
      continue;
    }

    if (kind === 'datetime-local') {
      if (!raw) {
        out[f.id] = null;
      } else {
        const d = new Date(raw);
        out[f.id] = Number.isFinite(d.getTime()) ? d.toISOString() : raw;
      }
      continue;
    }

    if (kind === 'date' && !raw) {
      out[f.id] = null;
      continue;
    }

    if (kind === 'select' && f.id === 'approvalAssigneeProfileId' && !raw) {
      continue;
    }

    if (raw || (kind !== 'select' && kind !== 'choice_cards')) {
      out[f.id] = raw;
    }
  }
  return out;
}
