/**
 * Mind Light Demo Nonprofit
 *
 * This nonprofit exists in the database and is accessible to everyone.
 * - Searchable by typing "test", "demo", "sandbox", or "mind light"
 * - Hidden from map markers (filtered out in MapView)
 * - Logged-in team members use normal RBAC; anonymous visitors still use “demo” browse
 * - No real donations processed
 */

export const PUBLIC_TEST_NONPROFIT_ID = 'mind-light-test-nonprofit';

// Horizons nonprofit ID — removed from demo data / map visibility
export const HORIZONS_NONPROFIT_ID = 'horizons-nonprofit';

/**
 * Check if we're running in development mode OR if the user has activated Staging Mode
 */
export const isDevelopment = () => {
    const isLocal = import.meta.env.DEV ||
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1';

    // Check for a beta signal in localStorage to allow testing on the live site
    const isBetaTier = localStorage.getItem('mindlight_beta_tier') === 'active';

    return isLocal || isBetaTier;
};

/**
 * Activate Staging Mode on a hosted environment
 */
export const activateStagingMode = (active = true) => {
    if (active) {
        localStorage.setItem('mindlight_beta_tier', 'active');
        console.log("⚡ STAGING MODE ACTIVATED: Test assets and features are now visible.");
    } else {
        localStorage.removeItem('mindlight_beta_tier');
        console.log("🔒 STAGING MODE DEACTIVATED: Returning to production view.");
    }
};

/**
 * Check if a nonprofit is a test/sandbox/demo nonprofit that should be hidden from the map
 */
export const isTestNonprofit = (nonprofitId) => {
    return nonprofitId === PUBLIC_TEST_NONPROFIT_ID ||
           nonprofitId === HORIZONS_NONPROFIT_ID;
};
