import type { ReportMetadata, ReportNode } from '@features/artifacts';
import type { ReportRun } from './types';

export function reject(path: string, message: string): never {
  throw new Error(`${path}: ${message}`);
}
export function attributes(node: ReportNode, allowed: string[], path: string): void {
  for (const key of Object.keys(node.attrs ?? {})) {
    if (!allowed.includes(key)) reject(path, `Unsupported attribute "${key}".`);
  }
}
export function safeLink(value: unknown, path: string): string {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) {
    return reject(path, 'Use an HTTP or HTTPS link.');
  }
  try {
    const url = new URL(value);
    if (url.username || url.password) reject(path, 'Links must not contain credentials.');
  } catch {
    return reject(path, 'The link is invalid.');
  }
  return value;
}
export function metricText(meta: ReportMetadata, id: string): string {
  const metric = meta.metrics.find((item) => item.id === id);
  if (!metric) return reject(id, 'Bound metric is missing.');
  const unavailable =
    metric.value === null || metric.provenance.gaps.some((gap) => gap.severity === 'blocking');
  let value = unavailable ? `Not available (${metric.state})` : String(metric.value);
  if (!unavailable && metric.value !== null && metric.currency) {
    if (!/^[A-Z]{3}$/.test(metric.currency)) reject(id, 'Currency code is invalid.');
    const formatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: metric.currency,
    });
    const digits = formatter.resolvedOptions().maximumFractionDigits;
    if (digits === undefined) reject(id, 'Currency precision is unavailable.');
    const normalized = Number(metric.value.toFixed(digits));
    const noise = Math.min(Number.EPSILON * Math.abs(metric.value) * 2, 1e-12);
    if (
      !Number.isSafeInteger(Math.round(normalized * 10 ** digits)) ||
      Math.abs(metric.value - normalized) > noise
    ) {
      return reject(id, 'Currency precision or currency code cannot be represented safely.');
    }
    value = formatter.format(normalized);
  } else if (!unavailable && metric.unit) value += ` ${metric.unit}`;
  const state = unavailable || metric.state === 'complete' ? '' : ` (${metric.state})`;
  const role = metric.role === 'target' ? ' [target]' : '';
  const references = metric.sourceIds
    .map((source) => `[${meta.sources.findIndex((s) => s.id === source) + 1}]`)
    .join('');
  return `${metric.label}: ${value}${state}${role} ${references}`.trim();
}
export function inlineRuns(nodes: ReportNode[], meta: ReportMetadata, path: string): ReportRun[] {
  return nodes.flatMap((node, index) => {
    const at = `${path}.content[${index}]`;
    attributes(node, node.type === 'reportMetric' ? ['metricId'] : [], at);
    if (node.type === 'hardBreak' && !node.content && !node.text && !node.marks?.length)
      return [{ text: '\n' }];
    if (node.type === 'reportMetric') {
      if (node.marks?.length) reject(at, 'Bound metric styling is controlled by the template.');
      return [{ text: metricText(meta, String(node.attrs?.metricId)), bold: true }];
    }
    if (node.type !== 'text' || typeof node.text !== 'string' || node.content)
      return reject(at, `Unsupported inline node "${node.type}".`);
    const run: ReportRun = { text: node.text };
    const refs: number[] = [];
    for (const mark of node.marks ?? []) {
      attributes(
        { type: mark.type, attrs: mark.attrs },
        mark.type === 'link'
          ? ['href', 'target', 'rel', 'class']
          : mark.type === 'citation'
            ? ['ref', 'h', 'v']
            : [],
        at,
      );
      if (['bold', 'italic', 'underline', 'strike'].includes(mark.type)) {
        if (mark.type === 'bold') run.bold = true;
        if (mark.type === 'italic') run.italic = true;
        if (mark.type === 'underline') run.underline = true;
        if (mark.type === 'strike') run.strike = true;
      } else if (mark.type === 'link') {
        run.link = safeLink(mark.attrs?.href, at);
        if (mark.attrs?.class) reject(at, 'Custom link classes are unsupported.');
      } else if (mark.type === 'citation') {
        const source = meta.sources.findIndex(
          (s) => s.id === mark.attrs?.ref || s.evidenceRef === mark.attrs?.ref,
        );
        if (source < 0) reject(at, 'Citation has no captured source.');
        refs.push(source + 1);
      } else reject(at, `Unsupported mark "${mark.type}".`);
    }
    return refs.length ? [run, { text: refs.map((ref) => `[${ref}]`).join('') }] : [run];
  });
}
