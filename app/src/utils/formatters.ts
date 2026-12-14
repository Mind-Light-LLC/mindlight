/**
 * Format EIN to XX-XXXXXXX standard
 * @param {string|number} ein
 * @returns {string}
 */
export const formatEIN = (ein) => {
  if (!ein) return '';
  const clean = String(ein).replace(/\D/g, '');
  if (clean.length === 9) {
    return `${clean.slice(0, 2)}-${clean.slice(2)}`;
  }
  return clean || String(ein);
};
