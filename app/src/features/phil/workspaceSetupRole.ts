/** Only fields the person actually stated. Blank stays unknown, never a guessed title. */
export function statedRolePatch(
  jobTitle: string,
  department: string,
): { job_title?: string; department?: string } {
  const patch: { job_title?: string; department?: string } = {};
  const title = jobTitle.trim();
  const dept = department.trim();
  if (title) patch.job_title = title;
  if (dept) patch.department = dept;
  return patch;
}

export function statedRolePhrase(jobTitle: string, department: string): string {
  const title = jobTitle.trim();
  const dept = department.trim();
  if (title && dept) return ` as ${title} in ${dept}`;
  if (title) return ` as ${title}`;
  if (dept) return ` in ${dept}`;
  return '';
}
