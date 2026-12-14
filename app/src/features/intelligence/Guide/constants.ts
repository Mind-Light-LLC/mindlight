import {
  FaBook,
  FaSearch,
  FaRocket,
  FaUsers,
  FaChartLine,
  FaDatabase,
  FaShieldAlt,
  FaQuestionCircle,
  FaChevronRight,
  FaTerminal,
  FaCog,
  FaLightbulb,
  FaCheckCircle,
  FaPlayCircle,
  FaCode,
  FaCube,
  FaLink,
  FaPowerOff,
  FaLocationArrow,
  FaSearchPlus,
  FaPlusCircle,
  FaUserCog,
  FaHistory,
  FaLayerGroup,
  FaVideo,
  FaBullseye,
  FaFileAlt,
  FaChevronDown,
} from 'react-icons/fa';

/** Fixed marketing Navbar height — keep in sync with `Navbar.tsx` (100px). */
export const GUIDE_NAV_OFFSET_PX = 100;

/** Sidebars start below the navbar + safe-area so nothing is clipped under `z-index: 100000`. */
export const guideSidebarTop = `calc(${GUIDE_NAV_OFFSET_PX}px + env(safe-area-inset-top, 0px))`;

export const guideSidebarHeight = `calc(100vh - ${GUIDE_NAV_OFFSET_PX}px - env(safe-area-inset-top, 0px))`;

/** Main column: match vertical start of sidebar inner content (nav + small gap). */
export const guideMainPaddingTop = `calc(${GUIDE_NAV_OFFSET_PX}px + 0.75rem + env(safe-area-inset-top, 0px))`;

export const IconMap = {
  FaBook,
  FaSearch,
  FaRocket,
  FaUsers,
  FaChartLine,
  FaDatabase,
  FaShieldAlt,
  FaQuestionCircle,
  FaChevronRight,
  FaTerminal,
  FaCog,
  FaLightbulb,
  FaCheckCircle,
  FaPlayCircle,
  FaCode,
  FaCube,
  FaLink,
  FaPowerOff,
  FaLocationArrow,
  FaSearchPlus,
  FaPlusCircle,
  FaUserCog,
  FaHistory,
  FaVideo,
  FaBullseye,
  FaFileAlt,
  FaChevronDown,
  FaLayerGroup,
};

export const sections = [
  {
    title: 'Getting Started',
    items: ['What is Mind Light?', 'Create your workspace', 'Pricing'],
    icon: FaBook,
  },
  {
    title: 'Using the App',
    items: ['The Workspace', 'Phil AI'],
    icon: FaCog,
  },
  {
    title: 'Data and Trust',
    items: ['Data Sources', 'Security and Privacy'],
    icon: FaShieldAlt,
  },
  {
    title: 'Technical',
    items: ['Architecture', 'Support'],
    icon: FaTerminal,
  },
];

export interface GuideStyles {
  bg: string;
  sidebarBg: string;
  text: string;
  subtext: string;
  border: string;
  accent: string;
  codeBg: string;
  cardBg: string;
  fontFamily: string;
}
