import { supabase } from '@lib/supabaseClient';
import { translateError } from './authHelpers';

export const enrollMfaApi = async ({ setAuthError }) => {
  if (!supabase) throw new Error('Authentication is not configured');
  setAuthError(null);
  try {
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      issuer: 'Mind Light',
    });
    if (error) throw error;
    return data;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }
};

export const verifyMfaApi = async (factorId, code, { setAuthError }) => {
  if (!supabase) throw new Error('Authentication is not configured');
  setAuthError(null);
  try {
    const challenge = await supabase.auth.mfa.challenge({ factorId });
    if (challenge.error) throw challenge.error;
    const challengeId = challenge.data.id;

    const verify = await supabase.auth.mfa.verify({
      factorId,
      challengeId,
      code,
    });
    if (verify.error) throw verify.error;
    return verify.data;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }
};

export const listMfaFactorsApi = async () => {
  if (!supabase) throw new Error('Authentication is not configured');
  try {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Failed to list MFA factors:', err);
    return null;
  }
};

export const unenrollMfaApi = async (factorId, { setAuthError }) => {
  if (!supabase) throw new Error('Authentication is not configured');
  try {
    const { data, error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) throw error;
    return data;
  } catch (err) {
    const friendlyError = translateError(err);
    setAuthError(friendlyError);
    throw new Error(friendlyError);
  }
};

export const getAalLevelApi = async () => {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Failed to get AAL level:', err);
    return null;
  }
};
