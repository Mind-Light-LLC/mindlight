/**
 * Turns a REST request's path and query into the arguments object a
 * capability takes. Types come from the route table; anything the route does
 * not name is refused, so a typo answers 400 instead of being silently ignored.
 *
 * No `any`. No em dashes.
 */

import type { ParamSpec, RestRoute } from './routes.ts';

export type ArgsResult =
  { ok: true; args: Record<string, unknown> } | { ok: false; detail: string };

function coerce(spec: ParamSpec, raw: string): { ok: true; value: unknown } | { ok: false } {
  switch (spec.type) {
    case 'string':
      return { ok: true, value: raw };
    case 'integer': {
      if (!/^-?\d+$/.test(raw)) return { ok: false };
      const n = Number(raw);
      return Number.isSafeInteger(n) ? { ok: true, value: n } : { ok: false };
    }
    case 'number': {
      const n = Number(raw);
      return raw.trim().length > 0 && Number.isFinite(n) ? { ok: true, value: n } : { ok: false };
    }
    case 'boolean':
      if (raw === 'true') return { ok: true, value: true };
      if (raw === 'false') return { ok: true, value: false };
      return { ok: false };
  }
}

export function buildArgs(
  route: RestRoute,
  pathParams: Record<string, string>,
  query: URLSearchParams,
): ArgsResult {
  const args: Record<string, unknown> = {};
  const byName = new Map(route.params.map((spec) => [spec.name, spec]));

  for (const [name, raw] of Object.entries(pathParams)) {
    args[name] = raw;
  }

  const seen = new Set<string>();
  const entries: Array<[string, string]> = [];
  query.forEach((raw, name) => entries.push([name, raw]));
  for (const [name, raw] of entries) {
    const spec = byName.get(name);
    if (!spec || spec.in !== 'query') {
      return { ok: false, detail: `Unknown query parameter: ${name}` };
    }
    if (seen.has(name)) {
      return { ok: false, detail: `Query parameter ${name} was given more than once` };
    }
    seen.add(name);
    const value = coerce(spec, raw);
    if (!value.ok) {
      return { ok: false, detail: `Query parameter ${name} must be a ${spec.type}` };
    }
    args[name] = value.value;
  }
  return { ok: true, args };
}
