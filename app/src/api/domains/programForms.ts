/**
 * programForms — intake forms that belong to a program.
 *
 * `nonprofit_forms` stores the questions as jsonb. This domain is the only
 * place that turns those rows into a validated `FormDescriptorV1`, so no caller
 * ever hands raw model output or a raw database blob to a renderer.
 *
 * Reads and writes here are STAFF-side. RLS on `nonprofit_forms` restricts every
 * verb to members of the owning org via `nonprofit_team`, which is the guard
 * this module relies on and does not re-implement.
 *
 * The public calls at the foot of this file (`getPublished`, `submit`) became
 * safe on 2026-08-03, when the insert guard on `form_responses` replaced the
 * old `(form_id IS NOT NULL)` check and `nonprofit_forms` gained a read policy
 * for published forms. Both were probed as `anon` before this code was written:
 * a legitimate submission is accepted, and a closed form, a spoofed
 * `nonprofit_id` and a nonexistent form id are each rejected by the database.
 */
import api from '@api/client';
import {
  parseFormDescriptor,
  type FormDescriptorV1,
  type DescriptorIssue,
} from '@/lib/formDescriptorV1';

export interface ProgramFormRow {
  id: string;
  nonprofit_id: string;
  program_id: string | null;
  title: string;
  description: string | null;
  form_type: string | null;
  is_active: boolean;
  allow_anonymous: boolean;
  collect_email: boolean;
  confirmation_message: string | null;
  response_count: number | null;
  updated_at?: string | null;
}

/** A row plus its parsed descriptor. `descriptor` is null when the blob is unusable. */
export interface ProgramForm extends ProgramFormRow {
  descriptor: FormDescriptorV1 | null;
  descriptorIssues: DescriptorIssue[];
}

const FORM_COLUMNS =
  'id, nonprofit_id, program_id, title, description, form_type, questions, is_active, allow_anonymous, collect_email, confirmation_message, response_count, updated_at';

type QueryChain = {
  select: (s: string) => QueryChain;
  eq: (c: string, v: unknown) => QueryChain;
  order: (c: string, o: { ascending: boolean }) => QueryChain;
  limit: (n: number) => QueryChain;
};

function hydrate(row: Record<string, unknown>): ProgramForm {
  // The stored blob is untrusted on the way OUT too: it may predate the current
  // field types, or have been written by a generator run we have since changed.
  const parsed = parseFormDescriptor({
    title: row.title,
    description: row.description,
    confirmationMessage: row.confirmation_message,
    ...(typeof row.questions === 'object' && row.questions ? row.questions : {}),
  });
  return {
    id: String(row.id),
    nonprofit_id: String(row.nonprofit_id ?? ''),
    program_id: (row.program_id as string | null) ?? null,
    title: String(row.title ?? ''),
    description: (row.description as string | null) ?? null,
    form_type: (row.form_type as string | null) ?? null,
    is_active: row.is_active === true,
    allow_anonymous: row.allow_anonymous === true,
    collect_email: row.collect_email === true,
    confirmation_message: (row.confirmation_message as string | null) ?? null,
    response_count: typeof row.response_count === 'number' ? row.response_count : 0,
    updated_at: (row.updated_at as string | null) ?? null,
    descriptor: parsed.descriptor,
    descriptorIssues: parsed.issues,
  };
}

export const programFormsApi = {
  /** Every form for one program, newest first. */
  listForProgram: async (
    programId: string,
  ): Promise<{ data: ProgramForm[]; error: Error | null }> => {
    const res = await api.query('nonprofit_forms', (q) => {
      const chain = q as QueryChain;
      return chain
        .select(FORM_COLUMNS)
        .eq('program_id', programId)
        .order('updated_at', { ascending: false })
        .limit(50);
    });
    const rows = (res.data as Record<string, unknown>[] | null) ?? [];
    return { data: rows.map(hydrate), error: (res.error as Error | null) ?? null };
  },

  updateDescriptor: (formId: string, descriptor: FormDescriptorV1) =>
    api.update('nonprofit_forms', formId, {
      title: descriptor.title,
      description: descriptor.description,
      questions: descriptor,
      confirmation_message: descriptor.confirmationMessage,
    }),

  /**
   * Publishing is a separate, explicit call rather than a field on the update
   * above, so it can never happen as a side effect of editing a question.
   */
  setPublished: (formId: string, published: boolean) =>
    api.update('nonprofit_forms', formId, {
      is_active: published,
      allow_anonymous: published,
    }),

  /**
   * One published form, for the public page. RLS decides: a draft or a
   * staff-only form simply returns nothing, so this never has to reason about
   * whether the caller is allowed to see it.
   */
  getPublished: async (
    formId: string,
  ): Promise<{ data: ProgramForm | null; error: Error | null }> => {
    const res = await api.query('nonprofit_forms', (q) => {
      const chain = q as QueryChain;
      return chain.select(FORM_COLUMNS).eq('id', formId).limit(1);
    });
    const rows = (res.data as Record<string, unknown>[] | null) ?? [];
    return {
      data: rows.length > 0 ? hydrate(rows[0]) : null,
      error: (res.error as Error | null) ?? null,
    };
  },

  /**
   * Record a public form submission through the rate-limited `donate-public`
   * (`submit-public-form`) Edge door so anonymous mobile/iMessage respondents
   * succeed without `anon` holding raw table `INSERT` on `form_responses`, and
   * receive an iMessage confirmation receipt when `receiptToken` is present.
   */
  submit: (
    form: ProgramForm,
    answers: Record<string, unknown>,
    options?: { receiptToken?: string | null },
  ) =>
    api.invoke('donate-public', {
      action: 'submit-public-form',
      formId: form.id,
      answers,
      ...(options?.receiptToken ? { receiptToken: options.receiptToken } : {}),
    }),
};
