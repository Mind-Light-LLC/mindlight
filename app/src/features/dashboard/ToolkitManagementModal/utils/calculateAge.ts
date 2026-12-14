export function calculateAge(dob: string | undefined): number | string {
  if (!dob) return '--';
  const birthDate = new Date(dob);
  const age = new Date().getFullYear() - birthDate.getFullYear();
  return age;
}
