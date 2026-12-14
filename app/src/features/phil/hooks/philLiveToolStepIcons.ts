import {
  Activity,
  Award,
  BadgeCheck,
  BookOpen,
  Building2,
  Calendar,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  FileText,
  HandHelping,
  Heart,
  HeartHandshake,
  History,
  Inbox,
  Layers,
  ListTodo,
  Map as MapIcon,
  MapPin,
  Megaphone,
  MessagesSquare,
  Phone,
  Plug,
  Presentation,
  ShieldCheck,
  Sparkles,
  UserMinus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { PhilLiveToolClass } from './philLiveToolStepLabels';

/**
 * Tool name to the Lucide icon its Phil 3.5 step row shows on the white plate.
 *
 * Source: the "Tool labels and icons" board on the Phil 3.5 design canvas,
 * including every icon it marks as changed. A tool the table does not name falls
 * through to the vertical heuristics, then to its class default, so a new tool
 * still gets a sensible plate. The icon is decoration: the row's words carry
 * the meaning, so the class is never conveyed by the icon alone.
 */
const TOOL_ICONS: Readonly<Record<string, LucideIcon>> = {
  // Donors
  list_top_donors: Users,
  list_lapsed_donors: UserMinus,
  list_unthanked_gifts: HeartHandshake,
  list_recent_donations: Heart,
  get_giving_summary: Heart,
  list_donor_call_list: Phone,
  // Finance
  list_recent_transactions: CircleDollarSign,
  get_burn_summary: Wallet,
  get_board_money_pack: Presentation,
  get_reporting_readiness: ClipboardList,
  get_program_cost_snapshot: CircleDollarSign,
  get_integration_status: Plug,
  list_funds: Wallet,
  list_budgets: Wallet,
  // Programs
  list_active_programs: Layers,
  get_program_detail: Layers,
  list_program_artifacts: FileText,
  get_program_surface_activity: Activity,
  list_program_campaigns: Megaphone,
  // Grants
  list_open_grants: Award,
  list_awarded_grants: Award,
  list_grant_allocations: Award,
  list_grant_applications: FileText,
  // Campaigns, Team, Events
  list_active_campaigns: Megaphone,
  list_team_members: Users,
  list_volunteers: HandHelping,
  list_coordination_loops: MessagesSquare,
  list_recent_events: Calendar,
  check_org_calendar: Calendar,
  // Giving Map, Verification, Home
  get_map_presence: MapPin,
  list_nearby_orgs: MapIcon,
  get_verification_status: BadgeCheck,
  list_verification_attestations: BadgeCheck,
  get_compliance_posture: ShieldCheck,
  list_open_work_items: Inbox,
  // Flag-gated thread reads (T24)
  get_activity_digest: Activity,
  get_teammate_activity: History,
  who_can_do: Users,
  // Reads outside the closed surface map
  search_knowledge: BookOpen,
  recall_memory: History,
  get_nonprofit_profile: Building2,
  read_grant_writing_skill: BookOpen,
  // Actions and skills
  apply_plan: ClipboardCheck,
  start_orchestration: ListTodo,
  run_skill: Sparkles,
  invoke_skill: Sparkles,
  generate_loi: FileText,
  draft_loi: FileText,
  generate_document: FileText,
  grant_writing_playbook: Sparkles,
};

function normalizedToolName(toolName: string): string {
  return toolName.trim().toLowerCase();
}

/** The class default: actions stage for approval, skills sparkle, reads open a book. */
function defaultIconForClass(toolClass: PhilLiveToolClass): LucideIcon {
  if (toolClass === 'action') return ClipboardCheck;
  if (toolClass === 'skill') return Sparkles;
  return BookOpen;
}

/** Vertical heuristics for names outside the table (older or generated tools). */
function verticalIcon(name: string): LucideIcon | null {
  if (name.startsWith('grant_')) {
    return name.includes('draft') || name.includes('document') ? FileText : Award;
  }
  if (name.includes('donation') || name.includes('gift')) return Heart;
  if (name.includes('donor')) return Users;
  if (name.includes('finance') || name.includes('transaction')) return CircleDollarSign;
  if (name.includes('program')) return Layers;
  if (name.includes('volunteer')) return HandHelping;
  if (name.includes('team')) return Users;
  if (name.includes('event')) return Calendar;
  if (name.includes('campaign')) return Megaphone;
  return null;
}

export function philLiveToolStepIcon(toolName: string, toolClass: PhilLiveToolClass): LucideIcon {
  const name = normalizedToolName(toolName);
  if (!name) return defaultIconForClass(toolClass);
  const mapped = TOOL_ICONS[name];
  if (mapped) return mapped;
  if (toolClass === 'action') return defaultIconForClass(toolClass);
  return verticalIcon(name) ?? defaultIconForClass(toolClass);
}
