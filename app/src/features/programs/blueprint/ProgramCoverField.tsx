import React from 'react';
import { uploadWorkspaceFile } from '@api';
import { validateImageFile } from '@lib/uploadGuard';
import { useToast } from '@components/ui/Toast';
import { CoverField, type CoverIconOption } from '@features/creation-studio';
import { ProgramCoverImage } from '../components/ProgramCoverImage';
import { PROGRAM_ICON_CATALOG } from '../components/programIconCatalog';
import { useResolvedCoverUrl } from '../components/useResolvedCoverUrl';
import { resolveProgramVisualIdentity } from '../components/programVisualIdentity';

/**
 * The cover, at the top of the composer rather than the bottom.
 *
 * WHAT THIS REVIVES. `nonprofit_programs.cover_image_url` has existed for
 * months, `ProgramCoverImage` renders it on the card and the workspace hero,
 * and the only uploader in the product lived in `ProgramWizard`, which is
 * mounted nowhere: `openProgramWizard` opens the Blueprint sheet. So the column
 * was live, the renderer was live, and no program created since the sheet
 * shipped could ever have a cover. This is that uploader, in the surface people
 * actually reach.
 *
 * The upload goes through the one shared contract, door `program_cover`, which
 * owns the path and the bucket. Failure is reported in place rather than as a
 * toast, because the person is looking right at the control.
 *
 * With no image and no chosen art this falls back to the program's own brand
 * ramp and category glyph, which is what the card already shows, so the preview
 * never lies about what an empty cover looks like.
 *
 * Since 2026-08-13 the chrome is the shared `CoverField`: the band, the rail of
 * generated covers, and the upload. Picking from the rail writes a gradient
 * string to `color`, which `programVisualIdentity` already passes through
 * verbatim, so the card renders the same art the composer showed. Before this,
 * an org with no photograph got the workspace accent in the composer and a
 * name-hashed ramp on the card: one cover, two colours, one screen.
 */
export interface ProgramCoverFieldProps {
  coverImageUrl: string | null;
  category: string | null;
  color: string | null;
  name: string;
  nonprofitId?: string;
  accent: string;
  /** The glyph the org picked; null means follow the name and category. */
  iconId?: string | null;
  // eslint-disable-next-line no-unused-vars
  onChange: (next: {
    cover_image_url?: string | null;
    color?: string | null;
    iconId?: string | null;
  }) => void;
}

/**
 * The catalog as the kit's option shape. Built once at module scope: it is a
 * fixed vocabulary, and rebuilding thirty-six elements on every keystroke in
 * the name field is work nobody asked for.
 */
/**
 * What an unnamed draft is called. Shared with `ProgramDraftPreview` so both
 * sides hash the same key and resolve the same brand ramp.
 */
export const UNNAMED_PROGRAM = 'Untitled program';

const ICON_OPTIONS: CoverIconOption[] = PROGRAM_ICON_CATALOG.map((entry) => ({
  id: entry.id,
  label: entry.label,
  render: (size: number) => <entry.Icon size={size} aria-hidden="true" />,
}));

export function ProgramCoverField({
  coverImageUrl,
  category,
  color,
  name,
  nonprofitId,
  accent,
  iconId = null,
  onChange,
}: ProgramCoverFieldProps): JSX.Element {
  // What "Auto" currently resolves to, so the rail can show the mark the
  // category already implies rather than an empty state.
  const inferredIconId = resolveProgramVisualIdentity({ name, category, iconId: null }).iconId;
  // The receipt door (DR-007), handed to the upload guard.
  const toast = useToast();
  /**
   * `validateImageFile`, then the shared upload contract. Handed to the kit as
   * a callback so the pattern kit never imports `@api`.
   */
  const upload = async (file: File): Promise<{ url: string | null; error?: string | null }> => {
    const { valid, reason } = validateImageFile(file, { toast });
    if (!valid) return { url: null, error: reason || 'That file is not an image we can use.' };

    // No org, no upload. The storage policy resolves the owning nonprofit from
    // the FIRST path segment, so a placeholder like `demo` resolves to nothing
    // and the insert is refused. Saying so beats a row-level-security error.
    if (!nonprofitId) {
      return { url: null, error: 'Pick an organization before adding a photo.' };
    }

    // Through the shared upload contract, door 'program_cover'. The contract
    // owns the path (first segment the org id, which is what
    // `storage_object_nonprofit_id` reads to authorize the write) and the
    // bucket, so the segment-order bug this comment used to describe is no
    // longer expressible here.
    //
    // The bucket is the PUBLIC one, because a program cover is rendered to
    // logged-out visitors: `resolvePrograms` in the discovery-public preview
    // profile reads `cover_image_url` straight through with no signing pass. In
    // the private bucket that is a dead image for exactly the audience the
    // program page exists for.
    const uploaded = await uploadWorkspaceFile({
      nonprofitId,
      file,
      source: 'program_cover',
      discipline: 'programs',
      title: file.name,
    });
    if (uploaded.error || !uploaded.data) {
      return {
        url: null,
        error: uploaded.error?.message || 'Upload failed. Your other changes are kept.',
      };
    }
    return { url: uploaded.data.publicUrl };
  };

  return (
    <CoverField
      imageUrl={coverImageUrl}
      color={color}
      accent={accent}
      label="Cover"
      hint="Pick one, or add a photo. Wide works best."
      height={118}
      onUpload={upload}
      useDisplayUrl={useResolvedCoverUrl}
      onChange={(next) => onChange({ cover_image_url: next.imageUrl, color: next.color })}
      iconOptions={ICON_OPTIONS}
      iconId={iconId}
      inferredIconId={inferredIconId}
      onIconChange={(next) => onChange({ iconId: next })}
      fallback={
        <ProgramCoverImage
          coverImageUrl={null}
          category={category}
          color={null}
          iconId={iconId}
          // The same string the preview card hashes. The brand ramp is picked
          // by hashing the name, and the two sides were passing different ones
          // ('' here, 'Untitled program' there), so an unnamed draft showed a
          // green cover in the composer and a purple one in the preview, a
          // hand's width apart. Choosing art still overrides both.
          name={name.trim() === '' ? UNNAMED_PROGRAM : name}
          accentHex={accent}
          variant="hero"
          data-testid="program-cover-preview"
        />
      }
    />
  );
}
