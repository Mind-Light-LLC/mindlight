import { z } from 'zod';
import { utcDateOnly } from '@lib/orgLocalDate';
import type { ReportNode } from './types';

const text = z
  .string()
  .min(1)
  .refine((v) => v.trim().length > 0, 'Empty identifier or text');
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const time = Date.parse(`${v}T00:00:00Z`);
    return Number.isFinite(time) && utcDateOnly(new Date(time)) === v;
  }, 'Invalid calendar date');
const nullableText = text.nullable();
const state = z.enum([
  'complete',
  'missing',
  'partial',
  'failed',
  'stale',
  'estimated',
  'not-applicable',
]);
const node: z.ZodType<ReportNode> = z.lazy(() =>
  z.strictObject({
    type: text,
    text: z.string().optional(),
    attrs: z.record(z.string(), z.json()).optional(),
    marks: z
      .array(z.strictObject({ type: text, attrs: z.record(z.string(), z.json()).optional() }))
      .optional(),
    content: z.array(node).optional(),
  }),
);
const scope = z.strictObject({
  nonprofitId: text,
  grantId: nullableText,
  programIds: z.array(text),
  reportFamily: text,
  periodStart: date,
  periodEnd: date,
  bounds: z.literal('inclusive'),
  recipient: z.string(),
  dueOn: date.nullable(),
  preparer: z.string(),
  reviewer: z.string(),
});
const template = z.strictObject({
  id: text,
  version: text,
  issuer: text,
  jurisdiction: text,
  framework: text,
  effectiveDate: date,
  sourceUrl: z.url().refine((url) => /^https?:\/\//.test(url), 'Use an HTTP or HTTPS source URL'),
  requiredFields: z.array(text),
  customization: text,
});
const provenance = z.strictObject({
  id: text,
  label: text,
  displayValue: z.string().optional(),
  formula: text,
  sources: z.array(
    z.strictObject({
      label: text,
      kind: z.enum(['workspace', 'integration', 'manual', 'public']),
      detail: z.string().optional(),
      href: z.string().optional(),
      rowCount: z.number().int().nonnegative().optional(),
    }),
  ),
  gaps: z.array(
    z.strictObject({
      severity: z.enum(['blocking', 'material', 'context']),
      statement: text,
      remedy: z.string().optional(),
    }),
  ),
  asOf: z.string().nullable().optional(),
  notation: z.strictObject({ latex: text, spoken: text }).optional(),
});
const metric = z.strictObject({
  id: text,
  label: text,
  nonprofitId: text,
  grantId: nullableText,
  periodStart: date,
  periodEnd: date,
  value: z.number().finite().nullable(),
  state,
  unit: text,
  currency: nullableText,
  role: z.enum(['actual', 'target', 'derived']),
  population: nullableText,
  denominator: z.number().finite().nullable(),
  sourceIds: z.array(text),
  provenance,
});
const asset = z.strictObject({
  state: z.enum(['captured', 'missing', 'unresolved']),
  sourceUrl: nullableText,
  sha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  dataUrl: nullableText,
});
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
export const reportDocumentSchema = z.strictObject({
  type: z.literal('doc'),
  content: z.array(node),
  attrs: z
    .strictObject({
      reporting: z.strictObject({
        schemaVersion: z.literal(1),
        reportId: text,
        title: text,
        scope,
        template,
        brand: z.strictObject({
          theme: z.strictObject({
            orgName: text,
            logoUrl: nullableText,
            accent: color,
            accentInk: color,
            fontHeading: text,
            fontBody: text,
            ground: color,
            ink: color,
          }),
          logo: asset,
          fontStatus: z.enum(['fallback', 'unresolved']),
        }),
        metrics: z.array(metric),
        sources: z.array(
          z.strictObject({
            id: text,
            nonprofitId: text,
            recordId: text,
            dateField: text,
            state,
            observedAt: z.iso.datetime({ offset: true }),
            value: z.json(),
            evidenceRef: nullableText,
          }),
        ),
        review: z.strictObject({
          status: z.enum(['draft', 'reviewed', 'changes-required']),
          reviewerId: nullableText,
          reviewedRevision: z.number().int().positive().nullable(),
          reviewedAt: z.iso.datetime({ offset: true }).nullable(),
          reviewedArtifactId: nullableText,
          reviewedCheckpointId: nullableText,
        }),
      }),
    })
    .catchall(z.json()),
});
export const savedReportSchema = z.strictObject({
  artifactId: text,
  nonprofitId: text,
  checkpointId: text,
  version: z.number().int().positive(),
  savedAt: z.iso.datetime({ offset: true }),
  actorId: text,
  doc: reportDocumentSchema,
});
