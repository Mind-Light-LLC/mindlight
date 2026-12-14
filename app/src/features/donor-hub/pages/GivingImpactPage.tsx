import { Sparkles } from 'lucide-react';
import { EmptyState } from '@components/ui/glass';
import PhilPrincipalBriefCard from '../components/PhilPrincipalBriefCard';
import type { DonorDonationRow } from '../types';

/**
 * Impact page, honest v1: per-gift impact stories arrive only after a
 * completed gift, backed by Phil v4.0's citation-grounded Donor Brief card.
 */
interface GivingImpactPageProps {
  donations?: DonorDonationRow[];
}

const GivingImpactPage = ({ donations = [] }: GivingImpactPageProps) => (
  <div>
    <h1 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 1.2rem' }}>Impact</h1>
    <EmptyState
      icon={Sparkles}
      size="sm"
      title="Impact stories arrive with your first gift"
      description="After a completed gift, updates from the organizations you support will appear here. We only show what actually happened."
    />
    <PhilPrincipalBriefCard donations={donations} defaultRole="donor" />
  </div>
);

export default GivingImpactPage;
