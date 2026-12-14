import { einDigitsOnly } from '../utils/einInputFormat';

export type CreateAccountRegistryPhase = 'searching' | 'pick' | 'ein' | null;

export type CreateAccountWorkspaceState = {
  canSubmit: boolean;
  description: string;
  label: string;
  tone: 'danger' | 'neutral' | 'success' | 'warning';
};

const EIN_DIGITS = 9;

export function resolveCreateAccountWorkspaceState(
  einPanelOpen: boolean,
  registryPhase: CreateAccountRegistryPhase,
  einInput: {
    raw: string;
    affiliationOk: boolean;
    affiliationMessage: string;
    verifying: boolean;
  },
): CreateAccountWorkspaceState {
  if (!einPanelOpen) {
    return {
      canSubmit: false,
      description:
        'Enter your organization name, then use Add your nonprofit to search Mind Light and the ProPublica nonprofit registry.',
      label: 'Organization',
      tone: 'neutral',
    };
  }

  if (registryPhase === 'searching') {
    return {
      canSubmit: false,
      description:
        'Searching Mind Light and ProPublica for organizations matching the name you entered…',
      label: 'Searching registry',
      tone: 'neutral',
    };
  }

  if (registryPhase === 'pick') {
    return {
      canSubmit: false,
      description:
        'Choose the row that matches your organization to load its EIN, or use “Not listed” to type your EIN manually.',
      label: 'Select a match',
      tone: 'neutral',
    };
  }

  const digits = einDigitsOnly(einInput.raw);
  if (einInput.verifying) {
    return {
      canSubmit: false,
      description:
        'Checking your EIN and work email (Mind Light directory or public website we find for this EIN)…',
      label: 'Verifying organization',
      tone: 'neutral',
    };
  }
  if (digits.length !== EIN_DIGITS) {
    return {
      canSubmit: false,
      description:
        'Enter all 9 digits of your IRS EIN (shown as XX-XXXXXXX), then verify with your work email.',
      label: 'EIN required',
      tone: 'neutral',
    };
  }
  if (!einInput.affiliationOk) {
    return {
      canSubmit: false,
      description:
        einInput.affiliationMessage ||
        'Enter your work email above, then verify. Your email domain must match the organization’s website on file or the public site we resolve for this EIN.',
      label: 'Verify work email & EIN',
      tone: einInput.affiliationMessage ? 'warning' : 'neutral',
    };
  }
  return {
    canSubmit: true,
    description:
      'Work email and EIN checks passed. You can create your account and open this workspace.',
    label: 'Ready to create account',
    tone: 'success',
  };
}
