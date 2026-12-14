import Checkbox from '@components/ui/Checkbox';
import { useState } from 'react';
import type { PhilPlanTierChoice } from './philFirstRunPlanOptions';
import { PhilFirstRunToolsSection } from './PhilFirstRunToolsSection';
import {
  badgeStyle,
  cardStyle,
  ghostActionStyle,
  hintStyle,
  inputStyle,
  sectionStyle,
  sectionTitleStyle,
} from './philFirstRunOnboardingStyles';

export type { PhilPlanTierChoice } from './philFirstRunPlanOptions';

export interface PhilSetupProgramDraft {
  name: string;
  description: string;
  source?: string;
  confirmed?: boolean;
}

export interface PhilRecurringSubscriptionDraft {
  vendor: string;
  amount: string;
  cadence: 'monthly' | 'annual';
}

export interface PhilFirstRunOnboardingPayload {
  jobTitle: string;
  department: string;
  responsibilities: string;
  priorities: string;
  inviteEmails: string[];
  programs?: PhilSetupProgramDraft[];
  selectedTools?: string[];
  recurringSubscriptions?: PhilRecurringSubscriptionDraft[];
  selectedPlanTier?: PhilPlanTierChoice;
}

export interface PhilFirstRunOnboardingCardProps {
  nonprofitName: string;
  loading?: boolean;
  discoveredPrograms?: Array<{ name: string; description?: string; source?: string }>;
  onSubmit: (payload: PhilFirstRunOnboardingPayload) => Promise<void> | void;
}

function readStagedRole(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = window.localStorage.getItem('mindlight_phil_onboarding_prompt');
    if (!raw) return '';
    const parsed = JSON.parse(raw) as { meta?: { provisionalPositionTitle?: string } };
    return parsed.meta?.provisionalPositionTitle?.trim() || '';
  } catch {
    return '';
  }
}

function programsFromDiscovery(
  discoveredPrograms: PhilFirstRunOnboardingCardProps['discoveredPrograms'],
): PhilSetupProgramDraft[] {
  if (!discoveredPrograms || discoveredPrograms.length === 0) {
    return [{ name: '', description: '', confirmed: true }];
  }
  return discoveredPrograms.map((item) => ({
    name: item.name,
    description: item.description ?? '',
    ...(item.source ? { source: item.source } : {}),
    confirmed: item.source === 'irs_990' ? false : true,
  }));
}

const PhilFirstRunOnboardingCard = ({
  nonprofitName,
  loading = false,
  discoveredPrograms = [],
  onSubmit,
}: PhilFirstRunOnboardingCardProps) => {
  const [jobTitle, setJobTitle] = useState(readStagedRole);
  const [department, setDepartment] = useState('');
  const [programs, setPrograms] = useState<PhilSetupProgramDraft[]>(() =>
    programsFromDiscovery(discoveredPrograms),
  );
  const [selectedTools, setSelectedTools] = useState<string[]>([]);
  const [recurringSubscriptions, setRecurringSubscriptions] = useState<
    PhilRecurringSubscriptionDraft[]
  >([{ vendor: '', amount: '', cadence: 'monthly' }]);
  const [selectedPlanTier, setSelectedPlanTier] = useState<PhilPlanTierChoice>('free');
  const hasIrsSuggestions = programs.some((program) => program.source === 'irs_990');

  const toggleTool = (toolId: string) => {
    setSelectedTools((prev) =>
      prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId],
    );
  };

  const updateProgram = (index: number, patch: Partial<PhilSetupProgramDraft>) => {
    setPrograms((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const updateSubscription = (index: number, patch: Partial<PhilRecurringSubscriptionDraft>) => {
    setRecurringSubscriptions((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  };

  const handleSubmit = () => {
    const confirmedPrograms = programs
      .filter((item) => {
        if (!item.name.trim()) return false;
        if (item.source === 'irs_990') return item.confirmed === true;
        return item.confirmed !== false;
      })
      .map((item) => ({
        name: item.name.trim(),
        description: item.description.trim(),
        ...(item.source ? { source: item.source } : {}),
        confirmed: true,
      }));
    const activeRecurring = recurringSubscriptions
      .filter((item) => item.vendor.trim().length > 0)
      .map((item) => ({
        vendor: item.vendor.trim(),
        amount: item.amount.trim(),
        cadence: item.cadence,
      }));

    void onSubmit({
      jobTitle: jobTitle.trim(),
      department: department.trim(),
      responsibilities: confirmedPrograms.map((item) => item.name).join(', '),
      priorities:
        selectedTools.length > 0
          ? `Connect ${selectedTools.join(', ')}`
          : 'Confirm programs and active subscriptions',
      inviteEmails: [],
      programs: confirmedPrograms,
      selectedTools,
      recurringSubscriptions: activeRecurring,
      selectedPlanTier,
    });
  };

  return (
    <div data-testid="phil-workspace-setup-card" style={cardStyle}>
      <h3
        style={{
          margin: '0 0 0.35rem',
          fontSize: '1.08rem',
          color: 'var(--ml-color-text-primary, #1c170f)',
        }}
      >
        Set up {nonprofitName} with Phil
      </h3>
      <p
        style={{
          margin: '0 0 1rem',
          fontSize: '13px',
          lineHeight: 1.55,
          color: 'var(--ml-color-text-muted, #6b6560)',
        }}
      >
        Tell Phil your role if you want to, then confirm the programs you still run. A blank role or
        department stays unknown. A Form 990 program is saved only after you check it.
      </p>

      <div style={{ display: 'grid', gap: '1rem' }}>
        <section style={sectionStyle}>
          <span style={sectionTitleStyle}>1. Your role</span>
          <p style={hintStyle}>
            Leave either field blank if you are not sure. Blank stays unknown.
          </p>
          <input
            data-testid="phil-setup-job-title"
            value={jobTitle}
            onChange={(event) => setJobTitle(event.target.value)}
            placeholder="Your role, if you want Phil to know it"
            aria-label="Your role"
            style={inputStyle}
          />
          <input
            data-testid="phil-setup-department"
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
            placeholder="Department, if you have one"
            aria-label="Department"
            style={inputStyle}
          />
        </section>

        <section style={sectionStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={sectionTitleStyle}>2. Active programs</span>
            <button
              type="button"
              data-testid="phil-setup-add-program"
              onClick={() =>
                setPrograms((prev) => [...prev, { name: '', description: '', confirmed: true }])
              }
              style={ghostActionStyle}
            >
              + Add program
            </button>
          </div>
          {hasIrsSuggestions ? (
            <p style={hintStyle}>
              Suggestions from your IRS Form 990. Check a program only if you still run it.
              Unchecked programs are not saved.
            </p>
          ) : null}
          {programs.map((program, idx) => (
            <div key={idx} style={{ display: 'grid', gap: '0.45rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {program.source ? (
                  <Checkbox
                    aria-label={`Confirm ${program.name || 'program'}`}
                    checked={program.confirmed === true}
                    onChange={(event) => updateProgram(idx, { confirmed: event.target.checked })}
                  />
                ) : null}
                <input
                  data-testid={`phil-setup-program-name-${idx}`}
                  value={program.name}
                  onChange={(event) => updateProgram(idx, { name: event.target.value })}
                  placeholder="Program name (e.g. Youth Mentorship)"
                  style={inputStyle}
                />
                {program.source === 'irs_990' ? <span style={badgeStyle}>IRS Form 990</span> : null}
              </div>
              <input
                data-testid={`phil-setup-program-desc-${idx}`}
                value={program.description}
                onChange={(event) => updateProgram(idx, { description: event.target.value })}
                placeholder="What this program does and who it serves"
                style={inputStyle}
              />
            </div>
          ))}
        </section>

        <PhilFirstRunToolsSection
          selectedTools={selectedTools}
          onToggleTool={toggleTool}
          recurringSubscriptions={recurringSubscriptions}
          onAddSubscription={() =>
            setRecurringSubscriptions((prev) => [
              ...prev,
              { vendor: '', amount: '', cadence: 'monthly' },
            ])
          }
          onUpdateSubscription={updateSubscription}
          selectedPlanTier={selectedPlanTier}
          onSelectPlan={setSelectedPlanTier}
        />
      </div>

      <button
        type="button"
        data-testid="phil-setup-submit"
        className="ml-glass-cta"
        style={{ marginTop: '1rem', width: '100%' }}
        disabled={loading}
        onClick={handleSubmit}
      >
        {loading ? 'Setting up workspace with Phil…' : 'Complete setup with Phil'}
      </button>
    </div>
  );
};

export default PhilFirstRunOnboardingCard;
