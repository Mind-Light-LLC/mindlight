import { useRef, useState } from 'react';
import { ImageIcon, Loader2, Upload } from 'lucide-react';
import { uploadNonprofitLogo } from '@api';
import { OrgLogo } from '@components/ui';
import { resolveOrgLogoUrl } from '@lib/orgLogoUrl';
import { SETTINGS_THEME as T, SETTINGS_TYPE as TY } from '../shell/settingsTheme';
import { SettingsCtaButton } from '../components/settingsUi';

/* ═══════════════════════════════════════════════════════════════════════════
   WORKSPACE LOGO

   This row used to be a status readout only. With a logo it said "Change via
   Organization Profile settings"; without one it said "Upload from Organization
   Profile settings". Both pointed at a screen that had no control, because no
   surface in the product ever wrote `logo_url`. An org whose signup enrichment
   missed its logo had a permanent red box and nothing to click.

   The uploaded URL is held locally as well as read from `nonprofit`, so the new
   logo appears the instant it lands rather than waiting on a parent refetch.

   Retinted 2026-08-13 onto the settings tokens. It carried nine light literals
   (white, near-black ink, a mid grey, a green, a red, and four neutral-black
   alphas), so on the evening scene it painted a near-black label on a
   near-black ground. The status hues are now `T.success` / `T.danger`, which
   the theme contract declares in both scene arms precisely because a status
   hue has to survive both grounds.
   ═══════════════════════════════════════════════════════════════════════════ */
export const WorkspaceLogoField = ({
  nonprofit,
  canManage = true,
  onRefresh,
}: {
  nonprofit?: { id?: string; name?: string | null; logo_url?: string | null } | null;
  canManage?: boolean;
  onRefresh?: (() => void) | null;
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  const logoUrl = uploadedUrl ?? resolveOrgLogoUrl(nonprofit);
  const orgId = nonprofit?.id ?? '';

  // Most logos on prod are hotlinked from the org's own website, so "we have a
  // URL" and "the logo renders" are different facts. Reporting the first as the
  // second in green is how an org never learns their logo died: on 2026-08-13
  // six orgs held a URL that returned nothing.
  const logoBroken = Boolean(logoUrl) && logoUrl === brokenUrl;
  const logoWorks = Boolean(logoUrl) && !logoBroken;
  const statusInk = logoWorks ? T.success : T.danger;

  const handlePick = async (file: File | undefined) => {
    if (!file || !orgId || !canManage) return;
    setBusy(true);
    setError(null);
    const { data, error: uploadError } = await uploadNonprofitLogo({ nonprofitId: orgId, file });
    setBusy(false);
    if (uploadError || !data) {
      setError(uploadError?.message ?? 'Could not upload that logo.');
      return;
    }
    setBrokenUrl(null);
    setUploadedUrl(data.logoUrl);
    onRefresh?.();
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.85rem',
          padding: '0.85rem 1rem',
          borderRadius: T.radiusGroup,
          background: T.field,
          border: `1px solid ${T.borderSubtle}`,
          fontFamily: T.font,
        }}
      >
        <OrgLogo
          src={logoUrl}
          alt=""
          onLoadError={setBrokenUrl}
          style={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            objectFit: 'contain',
            // A logo is usually a dark mark on transparency supplied by the org,
            // so its tile is light in BOTH scenes on purpose. That is a named
            // token rather than a literal precisely because it is the one
            // exception to "surfaces follow the scene"; see the theme contract.
            background: T.logoPlate,
            padding: '3px',
            border: `1px solid ${T.borderSubtle}`,
            flexShrink: 0,
          }}
          fallback={<ImageIcon size={16} color={T.danger} />}
          fallbackStyle={{
            width: '34px',
            height: '34px',
            borderRadius: '8px',
            background: T.hover,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        />

        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ ...TY.label, fontWeight: 600, color: statusInk }}>
            {logoBroken ? 'Logo is not loading' : logoUrl ? 'Logo set' : 'No logo added'}
          </div>
          <div style={{ ...TY.caption, color: T.muted }}>
            {logoBroken
              ? 'The saved image will not load, so your workspace and reports show your initial instead. Upload it here to host it with us.'
              : 'PNG, JPG, or WebP. Large images compress automatically for your workspace, reports, and profile.'}
          </div>
        </div>

        <SettingsCtaButton
          variant="secondary"
          size="compact"
          onClick={() => inputRef.current?.click()}
          disabled={busy || !orgId || !canManage}
          icon={
            busy ? (
              <Loader2 size={14} className="animate-spin" aria-hidden />
            ) : (
              <Upload size={14} aria-hidden />
            )
          }
        >
          {busy ? 'Uploading' : logoUrl ? 'Replace' : 'Upload logo'}
        </SettingsCtaButton>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          style={{ display: 'none' }}
          onChange={(e) => {
            void handlePick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>

      {error ? (
        <div style={{ marginTop: '0.5rem', ...TY.caption, color: T.danger }} role="alert">
          {error}
        </div>
      ) : null}
    </div>
  );
};
