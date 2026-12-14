/**
 * Latin American jurisdiction profiles (Edge / Deno runtime).
 *
 * THE LONG TAIL IS THE POINT OF THIS FILE. Seven of these countries have no
 * machine-readable national charity register at all. The honest product answer
 * is not to refuse them, and not to pretend a lookup exists; it is a fourth
 * tier where identity is established by document review and the organization's
 * own attestation, and where the workspace still works for grants, programs,
 * finances and Phil.
 *
 * Those seven share an identical shape, so they are built by `attested()` rather
 * than copied eight times. What differs between them is exactly three things:
 * the tax identifier and its format, the currency, and the address shape. Every
 * regulatory posture is the same conservative default, which is the correct
 * outcome when nothing has been researched: no rail, consent required, identity
 * attested.
 *
 * Brazil is the exception and gets a full profile: the CNPJ is a real national
 * identifier with open data behind it, and LGPD is a modelled regime rather than
 * an unresearched one.
 */

import { jurisdiction, type JurisdictionProfile } from '../jurisdictionTypes.ts';

/** The three things that actually differ across the no-registry long tail. */
interface AttestedInput {
  readonly name: string;
  readonly currency: string;
  readonly locale: string;
  readonly timezone: string;
  readonly addressFormat: string;
  readonly idLabel: string;
  readonly idShortLabel: string;
  readonly idMask: string | null;
  readonly idPattern: string;
  readonly idAuthority: string;
}

/**
 * Build a tier-4 profile: identity by attestation and document review, no
 * giving rail, consent required before any send. Deliberately uniform, so that
 * adding a country to the long tail is a ten-line data change and never a
 * decision about how strict to be.
 */
function attested(code: string, input: AttestedInput): JurisdictionProfile {
  return jurisdiction(code, {
    name: input.name,
    declaredTier: 'attested_workspace',
    language: input.locale,
    money: { currency: input.currency, locale: input.locale },
    identity: {
      label: input.idLabel,
      shortLabel: input.idShortLabel,
      mask: input.idMask,
      pattern: input.idPattern,
      helpText: `Your ${input.idShortLabel} as issued by ${input.idAuthority}.`,
      authority: input.idAuthority,
    },
    registry: {
      name: 'No central machine-readable register',
      kind: 'none',
      url: null,
      wired: false,
    },
    filing: null,
    rail: 'held',
    receipting: {
      issuer: 'none',
      instrument: null,
      note: 'No receipting mechanic is modelled for this jurisdiction. The organization issues its own acknowledgments outside the platform.',
    },
    comms: {
      regime: 'unresearched',
      law: 'Not yet modelled',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'We have not modelled this jurisdiction’s electronic marketing rules, so every send requires consent on file. This fails closed on purpose.',
    },
    grants: {
      wired: false,
      portals: [],
      note: 'No national grant portal is in the live registry for this country.',
    },
    addressFormat: input.addressFormat,
    timezone: input.timezone,
  });
}

const CENTRAL_AMERICA: readonly JurisdictionProfile[] = [
  attested('GT', {
    name: 'Guatemala',
    currency: 'GTQ',
    locale: 'es-GT',
    timezone: 'America/Guatemala',
    addressFormat: '{street}, {zone}, {city}, {department}',
    idLabel: 'Número de Identificación Tributaria (NIT)',
    idShortLabel: 'NIT',
    idMask: 'XXXXXXX-X',
    idPattern: '^\\d{6,9}[0-9K]$',
    idAuthority: 'Superintendencia de Administración Tributaria',
  }),
  attested('HN', {
    name: 'Honduras',
    currency: 'HNL',
    locale: 'es-HN',
    timezone: 'America/Tegucigalpa',
    addressFormat: '{street}, {city}, {department}',
    idLabel: 'Registro Tributario Nacional (RTN)',
    idShortLabel: 'RTN',
    idMask: 'XXXX-XXXX-XXXXX',
    idPattern: '^\\d{13,14}$',
    idAuthority: 'Servicio de Administración de Rentas',
  }),
  attested('SV', {
    name: 'El Salvador',
    currency: 'USD',
    locale: 'es-SV',
    timezone: 'America/El_Salvador',
    addressFormat: '{street}, {city}, {department}',
    idLabel: 'Número de Identificación Tributaria (NIT)',
    idShortLabel: 'NIT',
    idMask: 'XXXX-XXXXXX-XXX-X',
    idPattern: '^\\d{14}$',
    idAuthority: 'Ministerio de Hacienda',
  }),
  attested('NI', {
    name: 'Nicaragua',
    currency: 'NIO',
    locale: 'es-NI',
    timezone: 'America/Managua',
    addressFormat: '{street}, {city}, {department}',
    idLabel: 'Registro Único del Contribuyente (RUC)',
    idShortLabel: 'RUC',
    idMask: null,
    idPattern: '^[A-Z0-9]{13,14}$',
    idAuthority: 'Dirección General de Ingresos',
  }),
  attested('CR', {
    name: 'Costa Rica',
    currency: 'CRC',
    locale: 'es-CR',
    timezone: 'America/Costa_Rica',
    addressFormat: '{street}, {district}, {canton}, {province}',
    idLabel: 'Cédula Jurídica',
    idShortLabel: 'Cédula',
    idMask: 'X-XXX-XXXXXX',
    idPattern: '^\\d{10}$',
    idAuthority: 'Registro Nacional',
  }),
  attested('PA', {
    name: 'Panama',
    currency: 'PAB',
    locale: 'es-PA',
    timezone: 'America/Panama',
    addressFormat: '{street}, {city}, {province}',
    idLabel: 'Registro Único de Contribuyente (RUC)',
    idShortLabel: 'RUC',
    idMask: null,
    idPattern: '^[A-Z0-9]{6,20}$',
    idAuthority: 'Dirección General de Ingresos',
  }),
  attested('BZ', {
    name: 'Belize',
    currency: 'BZD',
    locale: 'en-BZ',
    timezone: 'America/Belize',
    addressFormat: '{street}, {city}, {district}',
    idLabel: 'Taxpayer Identification Number (TIN)',
    idShortLabel: 'TIN',
    idMask: 'XXXXXX',
    idPattern: '^\\d{6,9}$',
    idAuthority: 'Belize Tax Service',
  }),
];

export const LATIN_AMERICA_JURISDICTIONS: readonly JurisdictionProfile[] = [
  jurisdiction('BR', {
    name: 'Brazil',
    declaredTier: 'verified_workspace',
    language: 'pt-BR',
    money: { currency: 'BRL', locale: 'pt-BR' },
    identity: {
      label: 'Cadastro Nacional da Pessoa Jurídica (CNPJ)',
      shortLabel: 'CNPJ',
      mask: 'XX.XXX.XXX/XXXX-XX',
      pattern: '^\\d{14}$',
      helpText:
        'Fourteen digits, shown as XX.XXX.XXX/XXXX-XX on your Receita Federal registration.',
      authority: 'Receita Federal',
    },
    registry: {
      name: 'CNPJ open data (Receita Federal, with Brasil.IO as a bulk source)',
      kind: 'csv_download',
      url: 'https://www.gov.br/receitafederal',
      wired: false,
    },
    filing: {
      name: 'ECF and annual accountability report',
      authority: 'Receita Federal',
      note: 'CEBAS certification, where held, carries additional sector-specific reporting.',
    },
    rail: 'held',
    receipting: {
      issuer: 'organization',
      instrument: 'recibo de doação',
      note: 'Donor deductibility in Brazil is narrow and depends on the organization holding a specific certification, so a receipt is not automatically deductible.',
    },
    comms: {
      regime: 'unresearched',
      law: 'LGPD (not yet modelled)',
      model: 'opt_in',
      impliedConsentMonths: null,
      inquiryConsentMonths: null,
      unsubscribeHonorDays: 10,
      requiresPhysicalAddress: true,
      note: 'LGPD governs consent and legitimate interest here and we have not modelled which basis applies to nonprofit outreach. Sending is treated as consent-required.',
    },
    grants: {
      wired: false,
      portals: ['Transferegov (formerly SICONV)'],
      note: 'No Brazilian source is in the live registry yet.',
    },
    addressFormat: '{rua}, {numero}, {bairro}, {cidade} - {estado}, {cep}',
    timezone: 'America/Sao_Paulo',
  }),
  ...CENTRAL_AMERICA,
];
