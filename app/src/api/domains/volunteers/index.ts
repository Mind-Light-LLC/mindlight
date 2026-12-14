/**
 * Volunteers @api sub-barrel.
 *
 * The three volunteer blocks that used to sit inline in `src/api/index.ts` were
 * extracted here, verbatim, to stay under the 400 effective line modularity cap,
 * exactly as `domains/approvals` was before them. `src/api/index.ts` re-exports
 * this whole file, so every public `@api` import path is unchanged:
 * `import { volunteerSignupsApi } from '@api'` still resolves.
 *
 * They belong together rather than merely fitting together. An opportunity is
 * the ask, a signup is the answer, and the value settings are how the hours that
 * result get priced for a board packet or a grant report. The first two are the
 * record and the third is the lens over it.
 */

export { volunteerOpportunitiesApi } from '../volunteerOpportunities';
export { volunteerSignupsApi, signupPersonName } from '../volunteerSignups';
export { volunteerValueSettingsApi } from '../volunteerValueSettings';
export type {
  VolunteerValueSettingsRow,
  VolunteerValueSettingsInput,
} from '../volunteerValueSettings';
export {
  phoneQuestionnairesApi,
  type ApprovePhoneQuestionnaireResponse,
  type PhoneQuestionnaireAudience,
  type PhoneQuestionnaireStatusResponse,
  type PhoneQuestionnaireSummary,
  type PhoneQuestionnaireWorkItem,
  type StagePhoneQuestionnaireParams,
  type StagePhoneQuestionnaireResponse,
} from '../phoneQuestionnaires';
