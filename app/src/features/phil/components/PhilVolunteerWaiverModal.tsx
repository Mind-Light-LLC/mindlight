import { useState, type FormEvent } from 'react';
import Checkbox from '@components/ui/Checkbox';
import CustomSelect from '@components/ui/CustomSelect';
import {
  validateVolunteerOnboardingSubmission,
  type VolunteerDietaryPreference,
  type VolunteerOnboardingSubmission,
  type VolunteerTshirtSize,
} from '../contracts/philDataStandard';
import stencil from './philConnectorStencil.module.css';

export const TSHIRT_SIZES: readonly VolunteerTshirtSize[] = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  '2XL',
  '3XL',
];

export const DIETARY_OPTIONS: ReadonlyArray<{ value: VolunteerDietaryPreference; label: string }> =
  [
    { value: 'none', label: 'No preference' },
    { value: 'vegetarian', label: 'Vegetarian' },
    { value: 'vegan', label: 'Vegan' },
    { value: 'gluten_free', label: 'Gluten free' },
    { value: 'halal', label: 'Halal' },
    { value: 'kosher', label: 'Kosher' },
    { value: 'nut_free', label: 'Nut free' },
    { value: 'other', label: 'Other' },
  ];

export interface PhilVolunteerWaiverModalProps {
  shiftId: string;
  orgName: string;
  /** Waiver text supplied by the nonprofit. Rendered verbatim. */
  waiverTemplateText: string;
  waiverTemplateVersion: string;
  onSubmit: (submission: VolunteerOnboardingSubmission) => void;
  onCancel?: () => void;
  /** Injectable clock for deterministic date stamps. */
  now?: () => Date;
}

const FIELD = stencil.input;

export function PhilVolunteerWaiverModal(props: PhilVolunteerWaiverModalProps) {
  const { shiftId, orgName, waiverTemplateText, waiverTemplateVersion, onSubmit, onCancel } = props;
  const now = props.now ?? (() => new Date());
  const [tshirtSize, setTshirtSize] = useState<VolunteerTshirtSize>('M');
  const [dietary, setDietary] = useState<VolunteerDietaryPreference>('none');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [isMinor, setIsMinor] = useState(false);
  const [guardianEmail, setGuardianEmail] = useState('');
  const [ab506Ack, setAb506Ack] = useState(false);
  const [photoRelease, setPhotoRelease] = useState(false);
  const [signature, setSignature] = useState('');
  const [errors, setErrors] = useState<readonly string[]>([]);

  const stampDate = now().toISOString().slice(0, 10);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submission: VolunteerOnboardingSubmission = {
      shiftId,
      tshirtSize,
      dietaryPreference: dietary,
      dietaryNotes: dietary === 'other' ? dietaryNotes.trim() : undefined,
      emergencyContactName: contactName.trim(),
      emergencyContactPhone: contactPhone.trim(),
      isMinor,
      guardianEmail: isMinor ? guardianEmail.trim() : undefined,
      ab506Status: isMinor ? 'not_applicable' : 'pending_live_scan',
      waiverTemplateVersion,
      waiverSignedAtIso: isMinor ? undefined : now().toISOString(),
      photoReleaseOptIn: photoRelease,
    };
    const result = validateVolunteerOnboardingSubmission(submission);
    const problems: string[] = [...result.errors];
    if (!ab506Ack) problems.push('Please acknowledge the California AB 506 youth-safety notice');
    if (!isMinor && signature.trim().length === 0) {
      problems.push('Type your full name to sign electronically');
    }
    setErrors(problems);
    if (problems.length === 0) onSubmit(submission);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="waiver-title"
      className={stencil.modalShell}
    >
      <div className={stencil.modalHeader}>
        <div className={stencil.cardMeta}>
          <h2 id="waiver-title" className={stencil.modalTitle}>
            Volunteer waiver and onboarding
          </h2>
          <span className={stencil.modalSub}>
            Provided by {orgName} · Template version {waiverTemplateVersion}
          </span>
        </div>
      </div>
      <form onSubmit={handleSubmit} noValidate className={stencil.modalForm}>
        <div className={stencil.modalBody}>
          <section aria-label="Waiver text">
            <p className={stencil.subtitle}>
              This waiver is provided by {orgName}, not by Mind Light. Mind Light does not give
              legal advice. Template version {waiverTemplateVersion}.
            </p>
            <pre
              style={{
                maxHeight: '10rem',
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                borderRadius: '0.75rem',
                padding: '0.75rem',
                marginTop: '0.5rem',
                fontSize: '0.75rem',
                border: '1px solid var(--scene-border, var(--ml-color-border-subtle))',
                background: 'var(--scene-surface-card, var(--ml-elev-3))',
              }}
            >
              {waiverTemplateText}
            </pre>
          </section>

          <div>
            <span className={stencil.fieldLabel}>T-shirt size</span>
            <CustomSelect
              aria-label="T-shirt size"
              value={tshirtSize}
              onChange={(e) => setTshirtSize(e.target.value as VolunteerTshirtSize)}
              options={TSHIRT_SIZES.map((size) => ({ value: size, label: size }))}
            />
          </div>

          <div>
            <span className={stencil.fieldLabel}>Meal preference</span>
            <CustomSelect
              aria-label="Meal preference"
              value={dietary}
              onChange={(e) => setDietary(e.target.value as VolunteerDietaryPreference)}
              options={DIETARY_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
            />
          </div>
          {dietary === 'other' && (
            <label className={stencil.fieldLabel}>
              Dietary notes
              <input
                className={FIELD}
                value={dietaryNotes}
                onChange={(e) => setDietaryNotes(e.target.value)}
              />
            </label>
          )}

          <label className={stencil.fieldLabel}>
            Emergency contact name
            <input
              className={FIELD}
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
            />
          </label>
          <label className={stencil.fieldLabel}>
            Emergency contact phone
            <input
              className={FIELD}
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
            />
          </label>

          <fieldset
            style={{
              border: '1px solid var(--scene-border, var(--ml-color-border-subtle))',
              borderRadius: '0.75rem',
              padding: '0.65rem 0.85rem',
              fontSize: '0.8125rem',
            }}
          >
            <legend className={stencil.fieldLabel}>Age</legend>
            <label style={{ marginRight: '1rem' }}>
              <input
                type="radio"
                name="age"
                checked={!isMinor}
                onChange={() => setIsMinor(false)}
              />{' '}
              18+
            </label>
            <label>
              <input type="radio" name="age" checked={isMinor} onChange={() => setIsMinor(true)} />{' '}
              Under 18
            </label>
          </fieldset>

          {isMinor ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <p
                role="note"
                style={{
                  margin: 0,
                  padding: '0.65rem 0.8rem',
                  borderRadius: '0.75rem',
                  fontSize: '0.75rem',
                  border:
                    '1px solid color-mix(in srgb, var(--ml-color-accent-gold) 35%, transparent)',
                  background: 'color-mix(in srgb, var(--ml-color-accent-gold) 12%, transparent)',
                }}
              >
                California law requires a parent or legal guardian to sign the waiver for volunteers
                under 18. We will email them a secure e-sign link. You cannot sign for yourself.
              </p>
              <label className={stencil.fieldLabel}>
                Parent or guardian email
                <input
                  className={FIELD}
                  type="email"
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                />
              </label>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <label className={stencil.fieldLabel}>
                Electronic signature (type your full name)
                <input
                  className={FIELD}
                  value={signature}
                  onChange={(e) => setSignature(e.target.value)}
                />
              </label>
              <p className={stencil.subtitle}>Date: {stampDate}</p>
            </div>
          )}

          <label
            style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.8rem' }}
          >
            <Checkbox checked={ab506Ack} onChange={(e) => setAb506Ack(e.target.checked)} />
            <span>
              I acknowledge the California AB 506 youth-safety requirements, including background
              screening for adults who work with minors.
            </span>
          </label>
          <label
            style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.8rem' }}
          >
            <Checkbox checked={photoRelease} onChange={(e) => setPhotoRelease(e.target.checked)} />
            <span>Optional: I allow photos of me to be used by {orgName}.</span>
          </label>

          {errors.length > 0 && (
            <ul
              role="alert"
              className={stencil.errorBox}
              style={{ flexDirection: 'column', margin: 0 }}
            >
              {errors.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </div>

        <div className={stencil.modalFooter}>
          <span className={stencil.auditNote}>Timestamped copy emailed on completion</span>
          <div className={stencil.footerBtns}>
            {onCancel && (
              <button type="button" onClick={onCancel} className={stencil.secondaryBtn}>
                Cancel
              </button>
            )}
            <button type="submit" className={stencil.primaryBtn}>
              {isMinor ? 'Send Guardian E-Sign Link' : 'Sign and Submit'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
