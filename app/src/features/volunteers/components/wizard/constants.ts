/**
 * What is left of the create-wizard constants after creation moved to the
 * Blueprint side sheet.
 *
 * The category taxonomy, the recurrence set, the step labels and the calendar
 * date / time helpers all went with the wizard: the categories and recurrences
 * are now declared in `blueprint/volunteerOpportunityDraftContract` (a pure
 * module, which is why they could not stay here beside lucide-react icon
 * components), and the date and time controls come from the creation-studio
 * kit. Only the eligibility tags stayed, because `SpecialRequirementsTags` is
 * still the control the composer mounts.
 */
export const FONT = "'Manrope', sans-serif";

export const REQUIREMENT_TAGS = [
  { id: 'age_18', label: 'Must be 18+', emoji: '🔞', color: '#ef4444' },
  { id: 'age_21', label: 'Must be 21+', emoji: '🔞', color: '#dc2626' },
  { id: 'background_check', label: 'Background Check', emoji: '🛡️', color: '#6366f1' },
  { id: 'food_handler', label: "Food Handler's Card", emoji: '🍽️', color: '#f97316' },
  { id: 'drivers_license', label: "Driver's License", emoji: '🚗', color: '#3b82f6' },
  { id: 'first_aid', label: 'First Aid / CPR', emoji: '🩺', color: '#10b981' },
  { id: 'lifting', label: 'Able to Lift 25+ lbs', emoji: '💪', color: '#8b5cf6' },
  { id: 'bilingual', label: 'Bilingual Preferred', emoji: '🌐', color: '#14b8a6' },
  { id: 'own_transport', label: 'Own Transportation', emoji: '🚘', color: '#78716c' },
  { id: 'outdoor', label: 'Comfortable Outdoors', emoji: '🌲', color: '#22c55e' },
  { id: 'standing', label: 'Able to Stand 2+ hrs', emoji: '🧍', color: '#a855f7' },
  { id: 'tech_skills', label: 'Basic Computer Skills', emoji: '💻', color: '#0ea5e9' },
];
