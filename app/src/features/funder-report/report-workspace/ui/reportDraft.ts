import { loadGrantReportSources } from '@api';
import { loadGrantReportSnapshotBuilder } from '@features/funder-report';
import { captureReportBrand } from '@lib/export/reportAssets';
import type { DocumentTheme } from '@features/artifacts';
import type { NewReportProps, PreparedDraft, SetupFields } from './types';

const template = {
  id: 'mind-light-grant-management',
  version: '1',
  issuer: 'Mind Light',
  jurisdiction: 'Internal management use; recipient jurisdiction unselected',
  framework: 'Internal management draft; recipient and accounting standard review required',
  effectiveDate: '2026-09-09',
  sourceUrl: 'https://mindlight.studio',
  requiredFields: ['recipient', 'preparer', 'reviewer'],
  customization:
    'Issuer homepage reference. This saved structure is an internal management draft, not an official funder form, filing or audited financial statement.',
};
async function brandFor(
  theme: DocumentTheme,
  useConfiguredLogo: boolean,
  omit: boolean,
  file: File | null,
) {
  let logo: Blob | null = file;
  const sourceUrl = omit
    ? null
    : file
      ? 'https://mindlight.studio/report-logo-upload'
      : useConfiguredLogo
        ? theme.logoUrl
        : null;
  if (!omit && !file && sourceUrl) {
    const url = new URL(sourceUrl);
    if (url.protocol !== 'https:' || url.username || url.password)
      throw new Error('Upload the organization logo as a PNG or JPEG.');
    const response = await fetch(url.href, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok)
      throw new Error(
        'The saved logo could not be loaded. Upload its PNG or JPEG, or choose a report without a logo.',
      );
    logo = await response.blob();
  }
  const captured = await captureReportBrand({ ...theme, logoUrl: sourceUrl }, omit ? null : logo);
  if (captured.brand.logo.state === 'unresolved')
    throw new Error(captured.issues.map((issue) => issue.message).join(' '));
  return captured.brand;
}
export async function prepareGrantDraft(
  props: NewReportProps,
  fields: SetupFields,
  artifactId: string,
  file: File | null,
): Promise<PreparedDraft> {
  if (!fields.grantId || !fields.awardConfirmed)
    throw new Error('Choose the grant and confirm its award before preparing a report.');
  if (!props.awardedGrantIds.includes(fields.grantId))
    throw new Error('Choose an awarded grant from this organization before preparing a report.');
  if (!fields.recipient.trim() || !fields.preparer.trim() || !fields.reviewer.trim())
    throw new Error('Enter the recipient, preparer and reviewer.');
  if (props.brandError && !fields.fallbackBrandConfirmed)
    throw new Error(
      'Confirm the default report colors or restore the organization brand before continuing.',
    );
  const brand = await brandFor(
    { ...props.theme, orgName: props.organizationName },
    fields.useConfiguredLogo,
    fields.omitLogo,
    file,
  );
  const loaded = await loadGrantReportSources({
    nonprofitId: props.nonprofitId,
    grantId: fields.grantId,
  });
  if (!loaded.data)
    throw new Error(
      loaded.error?.message ||
        'The selected awarded grant is unavailable. Check the grant and your reporting access.',
    );
  const build = await loadGrantReportSnapshotBuilder();
  const result = build({
    artifactId,
    loaded,
    brand,
    setup: {
      nonprofitId: props.nonprofitId,
      grantId: fields.grantId,
      organizationName: props.organizationName,
      periodStart: fields.periodStart,
      periodEnd: fields.periodEnd,
      recipient: fields.recipient.trim(),
      dueOn: fields.dueOn || null,
      preparer: fields.preparer.trim(),
      reviewer: fields.reviewer.trim(),
      actorId: props.actorId,
      confirmedAt: new Date().toISOString(),
      currency: fields.currency.trim().toUpperCase(),
      singleCurrencyConfirmed: fields.currencyConfirmed,
      recipientRequirementsConfirmed: fields.recipientRequirementsConfirmed,
      narrative: { activities: fields.activities, challenges: fields.challenges },
      template,
    },
  });
  if (!result.doc) throw new Error(result.issues.join(' '));
  return { doc: result.doc, issues: result.issues };
}
