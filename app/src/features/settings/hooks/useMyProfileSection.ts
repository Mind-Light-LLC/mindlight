import { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '@api/client';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import {
  canonicalUserAvatarStoragePath,
  resolveStoredProfileAvatarUrl,
  withAvatarCacheBust,
} from '@lib/profileAvatar';
import { validateImageFile } from '@lib/uploadGuard';
import { useAlertDialog } from '@components/ui/AlertDialog';
import { useToast } from '@components/ui/Toast';

export type MyProfileEditable = {
  full_name: string;
  email: string;
  phone: string;
  avatar_url: string;
  job_title: string;
  department: string;
  birth_date: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg.trim();
  }
  return fallback;
}

const emptyProfile = (user: {
  email?: string | null;
  user_metadata?: { full_name?: string; avatar_url?: string; picture?: string };
}): MyProfileEditable => ({
  full_name: user?.user_metadata?.full_name || '',
  email: user?.email || '',
  phone: '',
  avatar_url:
    resolveStoredProfileAvatarUrl({
      metadata: (user?.user_metadata as Record<string, unknown> | undefined) ?? null,
    }) ?? '',
  job_title: '',
  department: '',
  birth_date: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
});

export type MyProfileTab = 'about' | 'work' | 'emergency';

export function useMyProfileSection() {
  const { user } = useAuth();
  const { fetchProfile } = useProfile();
  const alertDialog = useAlertDialog();
  // The receipt door (DR-007), handed to the upload guard and profile save.
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<MyProfileEditable>(emptyProfile({}));
  const [initialProfile, setInitialProfile] = useState<MyProfileEditable | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [showPhotoOptions, setShowPhotoOptions] = useState(false);
  const [activeTab, setActiveTab] = useState<MyProfileTab>('about');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadProfile = async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.list('profiles', { id: user.id }, { limit: 1 });

        if (data && data.length > 0) {
          const row = data[0] as Record<string, unknown>;
          const loaded: MyProfileEditable = {
            full_name: (row.full_name as string) || user?.user_metadata?.full_name || '',
            email: (row.email as string) || user?.email || '',
            phone: (row.phone as string) || '',
            avatar_url:
              resolveStoredProfileAvatarUrl({
                avatarUrl: row.avatar_url,
                metadata: (user?.user_metadata as Record<string, unknown> | undefined) ?? null,
              }) ?? '',
            job_title: (row.job_title as string) || '',
            department: (row.department as string) || '',
            birth_date: (row.birth_date as string) || '',
            emergency_contact_name: (row.emergency_contact_name as string) || '',
            emergency_contact_phone: (row.emergency_contact_phone as string) || '',
          };
          setProfile(loaded);
          setInitialProfile(loaded);
        } else {
          const def = emptyProfile(user);
          setProfile(def);
          setInitialProfile(def);
        }
      } catch (err) {
        console.error('[useMyProfileSection] Failed to load profile:', err);
      } finally {
        setLoading(false);
      }
    };
    void loadProfile();
  }, [user]);

  const handleChange = useCallback((field: keyof MyProfileEditable, value: string) => {
    setProfile((prev) => ({ ...prev, [field]: value }));
  }, []);

  const handleSave = useCallback(async () => {
    if (!user?.id) return;
    setSaving(true);
    try {
      const res = await api.update('profiles', user.id, {
        full_name: profile.full_name,
        phone: profile.phone,
        job_title: profile.job_title,
        avatar_url: profile.avatar_url || null,
      });
      if (res.error) throw res.error;
      setInitialProfile(profile);
      await fetchProfile(user.id, { silent: true });
      toast.success('Profile saved.');
    } catch (err: unknown) {
      console.error('[useMyProfileSection] Save error:', err);
      const msg = errorMessage(err, 'Unknown error');
      alertDialog({
        title: 'Save failed',
        message: 'Failed to save profile: ' + msg,
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  }, [user?.id, profile, fetchProfile, alertDialog, toast]);

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const { valid, reason } = validateImageFile(file, { toast });
      if (!valid) {
        alertDialog({ title: 'Invalid file', message: reason, variant: 'warning' });
        return;
      }
      setCropFile(file);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setShowPhotoOptions(false);
    },
    [alertDialog, toast],
  );

  const handleCropComplete = useCallback(
    async (croppedBlob: Blob) => {
      setCropFile(null);
      if (!user?.id) return;
      try {
        setSaving(true);
        const relativePath = canonicalUserAvatarStoragePath(user.id);
        const file = new File([croppedBlob], relativePath.replace(/\//g, '_'), {
          type: 'image/webp',
        });
        const res = await api.upload('avatars', relativePath, file, {
          upsert: true,
          skipImageRecompress: true,
        });
        if (res.error) throw res.error;

        if (res.url) {
          // Same storage path every upload means identical URL and stale cached image.
          // Store a versioned URL so the new photo shows and propagates everywhere
          // avatar_url is read (team directory, chat, assignees).
          const bustedUrl = withAvatarCacheBust(res.url);
          const updateRes = await api.update('profiles', user.id, { avatar_url: bustedUrl });
          if (updateRes.error) throw updateRes.error;
          setProfile((prev) => {
            const next = { ...prev, avatar_url: bustedUrl };
            setInitialProfile(next);
            return next;
          });
          await fetchProfile(user.id, { silent: true });
        }
      } catch (err: unknown) {
        console.error('Failed to upload avatar:', err);
        const msg = errorMessage(err, 'Unknown error');
        alertDialog({
          title: 'Upload failed',
          message: 'Failed to upload avatar: ' + msg,
          variant: 'error',
        });
      } finally {
        setSaving(false);
      }
    },
    [user?.id, fetchProfile, alertDialog],
  );

  const removeAvatar = useCallback(async () => {
    if (!user?.id) return;
    setSaving(true);
    try {
      const updateRes = await api.update('profiles', user.id, { avatar_url: null });
      if (updateRes.error) throw updateRes.error;
      setProfile((prev) => ({ ...prev, avatar_url: '' }));
      setInitialProfile((prev) => (prev ? { ...prev, avatar_url: '' } : null));
      await fetchProfile(user.id, { silent: true });
    } catch (err: unknown) {
      console.error('Failed to remove avatar:', err);
      const msg = errorMessage(err, 'Could not remove photo');
      alertDialog({ title: 'Something went wrong', message: msg, variant: 'error' });
    } finally {
      setSaving(false);
      setShowPhotoOptions(false);
    }
  }, [user?.id, fetchProfile, alertDialog]);

  const isDirty =
    initialProfile !== null && JSON.stringify(initialProfile) !== JSON.stringify(profile);

  return {
    user,
    loading,
    saving,
    profile,
    handleChange,
    handleSave,
    cropFile,
    setCropFile,
    showPhotoOptions,
    setShowPhotoOptions,
    fileInputRef,
    handleFileSelect,
    handleCropComplete,
    removeAvatar,
    isDirty,
    activeTab,
    setActiveTab,
  };
}
