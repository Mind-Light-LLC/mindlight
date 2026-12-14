/**
 * Map Helper Functions & Constants
 */
import {
  FaHandsHelping,
  FaHeartbeat,
  FaGraduationCap,
  FaUserFriends,
  FaLeaf,
  FaGlobe,
  FaUsers,
  FaPaw,
  FaPalette,
  FaBlind,
  FaFilm,
} from 'react-icons/fa';

export const CATEGORY_ICONS = {
  'Community Services': FaHandsHelping,
  'Health & Wellness': FaHeartbeat,
  Education: FaGraduationCap,
  'Youth Mentorship': FaUserFriends,
  Environment: FaLeaf,
  International: FaGlobe,
  'Community Engagement': FaUsers,
  'Animal Welfare': FaPaw,
  'Arts & Culture': FaPalette,
  'Senior Services': FaBlind,
  'Mind Light Film': FaFilm,
};

export const CATEGORY_COLORS = {
  'Human Services': '#FF8A80',
  'Community Services': '#FF8A80', // alias
  Education: '#82B1FF',
  Health: '#FF80AB',
  'Health & Wellness': '#FF80AB', // alias
  'Arts & Culture': '#EA80FC',
  Environment: '#69F0AE',
  'Animal Welfare': '#FFAB40',
  International: '#80D8FF',
  Religion: '#FFD180',
  'Community Development': '#B388FF',
  'Community Engagement': '#B388FF', // alias
  'Civil Rights': '#FF9E80',
  'Economic Empowerment': '#84FFFF',
  'Youth Mentorship': '#82B1FF',
  'Senior Services': '#AEC6CF',
  'Youth Development': '#FFF176',
  'Sports & Recreation': '#C6FF00',
  'Mind Light Film': '#F5EFE0',
};

export const getCategoryIcon = (category) => {
  const primaryCategory = (category || '').split(',')[0].trim();
  return CATEGORY_ICONS[primaryCategory] || FaHandsHelping;
};

/**
 * Identify partners who deserve maximum map territory sovereignty
 */
export const isPartner = (np) => {
  if (!np) return false;
  // Founding Partner Status (The Elites)
  if (np.quality_tier === 'founding_partner') return true;
  // Verified Partners
  if (np.quality_tier === 'verified' || np.quality_tier === 'premium') return true;
  // Active Content Partners (Video)
  if (np.quality_tier === 'video_partner') return true;
  // Legacy support for plan types
  if (np.plan_type === 'verified_partner') return true;
  return false;
};

/**
 * Determine marker color based on category and state
 */
export const getMarkerColor = (category, _isFiltering = false, isVerified = false) => {
  if (isVerified) return '#D4AF37'; // Gold for verified
  if (category === 'Mind Light Film') return '#D4AF37';

  const primaryCategory = (category || '').split(',')[0].trim();
  return CATEGORY_COLORS[primaryCategory] || '#7EB5A6';
};
