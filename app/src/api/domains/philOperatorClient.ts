import api from '../client';
import { invokePhilAction } from './intelligence/philInvoke';

export const forgetPhilMemoryEntry = async (
  id: string,
  expectedEntityVersion?: number | null,
  runtimeVersion?: string | null,
) => {
  const result = await invokePhilAction('memory-forget', {
    id,
    expectedEntityVersion: expectedEntityVersion ?? null,
    runtimeVersion: runtimeVersion || null,
  });
  return { data: result.data, error: result.error };
};

export const logPhilInteraction = async (params: {
  nonprofitId: string;
  userId: string;
  message: string;
  response: string;
  contextType?: string;
  grantId?: string | null;
  sectionId?: string | null;
}) => {
  const { data, error } = await api.supabase
    .from('phil_interactions')
    .insert({
      nonprofit_id: params.nonprofitId,
      user_id: params.userId,
      message: params.message.slice(0, 8000),
      response: params.response.slice(0, 24000),
      context_type: params.contextType || 'general',
      grant_id: params.grantId ?? null,
      section_id: params.sectionId ?? null,
    })
    .select('id')
    .single();
  return { data, error };
};

export const updatePhilInteractionFeedback = async (
  id: string,
  opts: { helpfulRating?: number; userFeedback?: string | null },
) => {
  const patch: Record<string, unknown> = {};
  if (typeof opts.helpfulRating === 'number') patch.helpful_rating = opts.helpfulRating;
  if (opts.userFeedback !== undefined) patch.user_feedback = opts.userFeedback;
  if (Object.keys(patch).length === 0) return { error: null };
  const { error } = await api.supabase.from('phil_interactions').update(patch).eq('id', id);
  return { error };
};
