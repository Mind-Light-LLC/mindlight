import GivingTab from '../components/GivingTab';
import type { DonorDonationRow } from '../types';

/** Donations page: header plus the existing giving history content. */
export interface GivingDonationsPageProps {
  donations: DonorDonationRow[];
  donationsLoading: boolean;
  completedTotal: number;
}

const GivingDonationsPage = ({
  donations,
  donationsLoading,
  completedTotal,
}: GivingDonationsPageProps) => (
  <div>
    <h1 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 1.2rem' }}>Donations</h1>
    <GivingTab
      donations={donations}
      donationsLoading={donationsLoading}
      completedTotal={completedTotal}
    />
  </div>
);

export default GivingDonationsPage;
