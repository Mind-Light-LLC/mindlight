/**
 * Access tab rules with no React: the staff and board seats that reach Phil, and
 * each program's field line, from records the product already keeps
 * (`nonprofit_team`, `nonprofit_programs`, `program_field_channels`). Nothing is
 * invented: a roster that has not loaded is null, a program with no enrolled
 * phones reads "Not set up".
 */

interface Seat {
  id?: unknown;
  profile_id?: unknown;
  status?: unknown;
  role?: unknown;
  operator_role?: unknown;
  full_name?: unknown;
  invite_email?: unknown;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "executive_director" -> "Executive director". */
export function roleLabel(role: unknown): string {
  const raw = text(role).replace(/[_-]+/g, ' ').toLowerCase();
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Role not set';
}

const seatName = (seat: Seat): string =>
  text(seat.full_name) || text(seat.invite_email) || 'Name not recorded';

export interface StaffSeatRow {
  id: string;
  name: string;
  role: string;
  doors: string;
  status: string;
}

/** Active seats, each with the doors a staff seat uses. Null until the roster loads. */
export function buildStaffSeats(team: unknown, doors: readonly string[]): StaffSeatRow[] | null {
  if (!Array.isArray(team)) return null;
  return (team as Array<Seat | null>)
    .filter((seat): seat is Seat => seat?.status === 'active')
    .map((seat, index) => ({
      id: text(seat.id) || text(seat.profile_id) || `seat-${index}`,
      name: seatName(seat),
      role: roleLabel(text(seat.operator_role) || seat.role),
      doors: doors.join(', '),
      status: 'Active',
    }));
}

export interface FieldProgram {
  id: string;
  name?: unknown;
  lead_team_member_id?: unknown;
}

export interface FieldPhone {
  active: boolean;
}

export interface FieldProgramRow {
  id: string;
  name: string;
  lead: string;
  phones: string;
  line: string;
  tone: 'on' | 'off';
}

/** A program lead by team row id, falling back to profile id (programStaff's rule). */
function leadName(team: unknown, leadId: unknown): string {
  const id = text(leadId);
  if (!id || !Array.isArray(team)) return 'Not set';
  const seats = team as Array<Seat | null>;
  const seat =
    seats.find((row) => text(row?.id) === id) ?? seats.find((row) => text(row?.profile_id) === id);
  return seat ? seatName(seat) : 'Not set';
}

/** Each program, its lead, and whether any crew phone is enrolled on the field line. */
export function buildFieldPrograms(
  programs: readonly FieldProgram[],
  phonesByProgram: ReadonlyMap<string, readonly FieldPhone[]>,
  team: unknown,
): FieldProgramRow[] {
  return programs.map((program) => {
    const phones = phonesByProgram.get(program.id) ?? [];
    const active = phones.filter((phone) => phone.active).length;
    const setUp = phones.length > 0;
    return {
      id: program.id,
      name: text(program.name) || 'Unnamed program',
      lead: leadName(team, program.lead_team_member_id),
      phones: !setUp
        ? 'None'
        : active === phones.length
          ? plural(active, 'phone', 'phones')
          : `${active} of ${phones.length} active`,
      line: setUp ? 'Set up' : 'Not set up',
      tone: setUp ? 'on' : 'off',
    };
  });
}
