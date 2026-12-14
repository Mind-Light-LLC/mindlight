# Forms

Renders a `FormDescriptorV1` for the person filling it in, and records what they
send.

## What this is not

There is no form builder in here, and no generated code. A form is a **spec**
(`src/lib/formDescriptorV1.ts`) that a model produced by constrained generation
into a closed schema. This feature only draws it. See
[`formDescriptorV1.ts`](../../lib/formDescriptorV1.ts) for why a descriptor
rather than code: security, theming, one renderer to fix, and portability to
surfaces that are not a screen.

The practical consequence: the model never picks a colour. Appearance comes from
`FormDescriptorFields`, so a generated form is correct in both scenes and stays
correct when the design system moves.

## Reachability

Both halves were probed against production as `anon` on 2026-08-03 before this
code was written, not asserted from the migration text.

| Surface                        | Guard                                                                                        |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| Reading a form at `/f/:formId` | `nonprofit_forms` policy "Anyone can read a published form", `is_active AND allow_anonymous` |
| Submitting                     | `form_responses` policy "Submit to a published form that accepts submissions"                |

Rejected by the database, verified: a closed form, a `nonprofit_id` that does not
match the form's org, and a form id that does not exist. Accepted: a legitimate
submission to a published form.

`nonprofit_id` is read off the form row rather than taken from the caller, and
the insert policy re-checks the two agree, so tampering in the browser buys
nothing.

**The bug worth remembering:** the first version of the insert guard rejected
_every_ submission, including valid ones, because its `EXISTS` subquery reads
`nonprofit_forms` as the inserting role and `anon` could not see that table. A
negatives-only probe would have called it a success. Probe the happy path too.

## Files

- `PublicFormPage.tsx` — the respondent's page, routed at `/f/:formId`.
- `FormDescriptorFields.tsx` — descriptor to controls, plus `findMissingRequired`.

## Boundaries

- Import via `@features/forms`.
- Data access through `programFormsApi` in `@api`, never a direct client.
- Answers are keyed by the descriptor's stable field `key`, so rewording a
  question's label never orphans answers already collected.
