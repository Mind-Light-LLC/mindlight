import type { AssistantActionHandler } from '../../../assistantActionsTypes';
import { guardedUpdate } from './guardedUpdate';
import { readTextEdit } from './editInput';

/**
 * `org_profile_update`: plain fields of the caller's own organization record, the
 * ones the Giving Map public profile editor edits. Contact, executive director and
 * mailing address fields are edited in Settings, which is not a write surface
 * (founder decision 2026-07-28), so they are not here.
 *
 * The keys and columns match the Edge declaration in
 * `supabase/functions/_shared/lam/tools/orgPeople.ts` (same name each side). The
 * org is always the session's own (`nonprofitId`), never an id from the model.
 * Who may edit it by hand is the `nonprofits` update policy (owner, active org
 * admin, or platform admin), which the write runs under; zero rows is a refusal.
 */

const LABELS: Readonly<Record<string, string>> = {
  name: 'Organization name',
  tagline: 'Tagline',
  map_sidebar_summary: 'Short description',
  service_geography: 'Where you serve',
  website_url: 'Website',
  facebook_url: 'Facebook',
  instagram_url: 'Instagram',
  linkedin_url: 'LinkedIn',
  twitter_url: 'X (Twitter)',
  video_url: 'Film link',
};

export const ORG_PROFILE_COLUMNS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.keys(LABELS).map((key) => [key, key]),
);

function shapeProblem(key: string, value: string): string | null {
  if (key.endsWith('_url') && !/^https?:\/\/\S+$/i.test(value)) {
    return `${LABELS[key]} must be a full link starting with https://.`;
  }
  return null;
}

export const orgProfileUpdate: AssistantActionHandler = async (payload, nonprofitId) => {
  const patch: Record<string, string | null> = {};
  for (const [key, label] of Object.entries(LABELS)) {
    const edit = readTextEdit(payload, key, label);
    if (edit.kind === 'absent') continue;
    if (edit.kind === 'invalid') return { success: false, data: null, message: edit.message };
    if (edit.value !== null) {
      const problem = shapeProblem(key, edit.value);
      if (problem) return { success: false, data: null, message: problem };
    }
    patch[key] = edit.value;
  }
  if ('name' in patch && patch.name === null) {
    return { success: false, data: null, message: 'An organization needs a name.' };
  }

  return guardedUpdate(payload, nonprofitId, {
    table: 'nonprofits',
    rowId: nonprofitId,
    isOrgRow: true,
    readColumns: Object.keys(patch),
    columns: ORG_PROFILE_COLUMNS,
    patch,
    notFound: 'I could not find your organization record.',
    denied:
      'Your role cannot edit the organization profile, so nothing was changed. An owner or admin can approve it.',
    success: 'Your organization profile is updated.',
  });
};
