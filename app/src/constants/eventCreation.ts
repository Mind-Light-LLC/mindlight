import {
  FaMusic,
  FaGift,
  FaTshirt,
  FaUtensils,
  FaParking,
  FaBed,
  FaInfoCircle,
  FaLink,
  FaDollarSign,
} from 'react-icons/fa';

export const EVENT_TEMPLATES = [
  {
    id: 'gala',
    label: 'ELEGANT GALA',
    title: 'ANNUAL CHARITY GALA',
    image:
      'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=1200&q=80',
    description: 'A night of elegance and impact.',
  },
  {
    id: 'fundraiser',
    label: 'FUNDRAISER',
    title: 'COMMUNITY FUNDRAISER',
    image:
      'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=1200&q=80',
    description: 'Join us for a day of giving back.',
  },
  {
    id: 'walk',
    label: 'WELLNESS WALK',
    title: '5K IMPACT WALK',
    image:
      'https://images.unsplash.com/photo-1476480862126-209bfaa8edc8?auto=format&fit=crop&w=1200&q=80',
    description: 'Walking together for a better world.',
  },
  {
    id: 'workshop',
    label: 'WORKSHOP',
    title: 'SKILLS & IMPACT SESSION',
    image:
      'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=1200&q=80',
    description: 'Learning, growing, and building community.',
  },
  {
    id: 'volunteer',
    label: 'VOLUNTEER DAY',
    title: 'ACTION DAY',
    image:
      'https://images.unsplash.com/photo-1559027615-cd837c92d3ee?auto=format&fit=crop&w=1200&q=80',
    description: 'Hands-on impact for our neighbors.',
  },
];

export const EVENT_THEMES = [
  {
    id: 'standard',
    label: 'Obsidian',
    color: '#000000',
    gradient: 'linear-gradient(135deg, #000000 0%, #1a1a1a 100%)',
  },
  {
    id: 'fireworks',
    label: 'Fireworks',
    color: '#ff4444',
    gradient: 'linear-gradient(135deg, #ff4444 0%, #cc0000 100%)',
  },
  {
    id: 'gold',
    label: 'Gold Dust',
    color: '#D4AF37',
    gradient: 'linear-gradient(135deg, #D4AF37 0%, #8B7500 100%)',
  },
  {
    id: 'stars',
    label: 'Deep Space',
    color: '#1a1a2e',
    gradient: 'linear-gradient(135deg, #1a1a2e 0%, #0f0f1e 100%)',
  },
  {
    id: 'aurora',
    label: 'Aurora',
    color: '#00ff88',
    gradient: 'linear-gradient(135deg, #00ff88 0%, #00cc66 100%)',
  },
  {
    id: 'holiday',
    label: 'Winter',
    color: '#a1c4fd',
    gradient: 'linear-gradient(135deg, #a1c4fd 0%, #c2e9fb 100%)',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    color: '#111',
    gradient: 'linear-gradient(135deg, #111 0%, #000 100%)',
  },
];

export const TYPOGRAPHY_STYLES = [
  { id: 'classic', label: 'Classic', font: '"Georgia", serif', weight: '400' },
  { id: 'modern', label: 'Modern', font: '"Manrope", sans-serif', weight: '600' },
  { id: 'elegant', label: 'Elegant', font: '"Georgia", "Times New Roman", serif', weight: '400' },
  { id: 'digital', label: 'Digital', font: '"Manrope", sans-serif', weight: 'bold' },
  { id: 'futuristic', label: 'Futuristic', font: '"Manrope", sans-serif', weight: '800' },
  { id: 'literary', label: 'Literary', font: '"Georgia", serif', weight: '400' },
];

export const QUICK_ADD_FEATURES = [
  { id: 'link', label: 'Link', icon: FaLink, field: 'custom_link' },
  { id: 'playlist', label: 'Playlist', icon: FaMusic, field: 'playlist_url' },
  { id: 'registry', label: 'Registry', icon: FaGift, field: 'registry_url' },
  { id: 'dress_code', label: 'Dress Code', icon: FaTshirt, field: 'dress_code' },
  { id: 'food', label: 'Food', icon: FaUtensils, field: 'food_situation' },
  { id: 'parking', label: 'Parking', icon: FaParking, field: 'parking_info' },
  { id: 'accommodations', label: 'Stay', icon: FaBed, field: 'accommodations' },
  { id: 'fundraiser', label: 'Fundraiser', icon: FaDollarSign, field: 'fundraiser_goal' },
  { id: 'raffle', label: 'Raffle', icon: FaGift, field: 'raffle_items' },
  { id: 'info', label: 'Extra Info', icon: FaInfoCircle, field: 'additional_info' },
];
