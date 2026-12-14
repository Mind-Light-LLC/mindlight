import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router';
import { api, hasDonorPhilLiveCapability } from '@api';
import { useProfile } from '@contexts/UserProfileContext';
import { buildWorkspaceContextEntries, resolveWorkspaceNonprofitId } from '@lib/workspaceContexts';
import type { ProfileLike } from '@lib/auth/personaNavigation';
import RequireDonorContext from './RequireDonorContext';
import GivingWorkspaceLayout from './components/GivingWorkspaceLayout';
import GivingDonationsPage from './pages/GivingDonationsPage';
import GivingHomePage from './pages/GivingHomePage';
import GivingImpactPage from './pages/GivingImpactPage';
import GivingPaymentMethodsPage from './pages/GivingPaymentMethodsPage';
import GivingSavedPage from './pages/GivingSavedPage';
import GivingVolunteeringPage from './pages/GivingVolunteeringPage';
import { useDonorHubModel } from './hooks/useDonorHubModel';

/**
 * Inner routes mount only once donor context is confirmed, so the model
 * (and its once-per-mount favorites merge) runs once per workspace entry
 * and all tabs share one fetch cycle.
 */
/**
 * The workspace org's display name. The projection view serves every active
 * org; the base table is the fallback for the caller's own org while it is
 * not yet active (the view filters on status = 'active').
 */
async function readOrgName(nonprofitId: string): Promise<string | null> {
  for (const table of ['nonprofits_public', 'nonprofits']) {
    const { data, error } = await api.list(
      table,
      { id: nonprofitId },
      { select: 'id, name', limit: 1 },
    );
    const row =
      !error && Array.isArray(data) ? (data[0] as { name?: unknown } | undefined) : undefined;
    if (row && typeof row.name === 'string' && row.name) return row.name;
  }
  return null;
}

const GivingWorkspaceRoutes = () => {
  const model = useDonorHubModel();
  const { profile } = useProfile() as { profile: ProfileLike };
  const navigate = useNavigate();

  const nonprofitId = resolveWorkspaceNonprofitId(profile);
  const [nonprofitName, setNonprofitName] = useState<string | null>(null);

  useEffect(() => {
    if (!nonprofitId) return undefined;
    let cancelled = false;

    const fetchName = async () => {
      try {
        const name = await readOrgName(nonprofitId);
        if (!cancelled && name) setNonprofitName(name);
      } catch {
        // Fallback label "Your organization" keeps rendering.
      }
    };

    void fetchName();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const contexts = buildWorkspaceContextEntries({
    hasDonorContext: true,
    profile,
    nonprofitName,
  });
  const rawCapabilities = (profile as { capabilities?: unknown } | null)?.capabilities;
  const livePhilEnabled = hasDonorPhilLiveCapability(
    Array.isArray(rawCapabilities) ? (rawCapabilities as string[]) : null,
  );

  return (
    <Routes>
      <Route
        element={
          <GivingWorkspaceLayout
            activeContextId="personal-giving"
            contexts={contexts}
            createOrJoinHref="/create-account"
            onNavigate={(href) => navigate(href)}
          />
        }
      >
        <Route
          index
          element={
            <GivingHomePage
              donations={model.donations}
              donationsLoading={model.donationsLoading}
              livePhilEnabled={livePhilEnabled}
            />
          }
        />
        <Route
          path="donations"
          element={
            <GivingDonationsPage
              donations={model.donations}
              donationsLoading={model.donationsLoading}
              completedTotal={model.completedTotal}
            />
          }
        />
        <Route path="impact" element={<GivingImpactPage donations={model.donations} />} />
        <Route
          path="saved"
          element={
            <GivingSavedPage savedOrgs={model.savedOrgs} savedLoading={model.savedLoading} />
          }
        />
        <Route
          path="volunteering"
          element={
            <GivingVolunteeringPage
              upcomingEvents={model.upcomingEvents}
              volunteerLogs={model.volunteerLogs}
              totalHours={model.totalHours}
            />
          }
        />
        <Route
          path="payment-methods"
          element={
            <GivingPaymentMethodsPage
              donations={model.donations}
              livePhilEnabled={livePhilEnabled}
            />
          }
        />
        <Route path="*" element={<Navigate to="/giving" replace />} />
      </Route>
    </Routes>
  );
};

/** The /giving/* route element: donor-context guard around the workspace. */
function GivingWorkspacePage() {
  return (
    <RequireDonorContext>
      <GivingWorkspaceRoutes />
    </RequireDonorContext>
  );
}

export default GivingWorkspacePage;
