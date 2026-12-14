import SavedOrgsTab from '../components/SavedOrgsTab';
import type { SavedOrgRow } from '../types';

/** Saved page: header plus the existing saved organizations content. */
export interface GivingSavedPageProps {
  savedOrgs: SavedOrgRow[];
  savedLoading: boolean;
}

const GivingSavedPage = ({ savedOrgs, savedLoading }: GivingSavedPageProps) => (
  <div>
    <h1 style={{ fontSize: '1.05rem', fontWeight: 800, margin: '0 0 1.2rem' }}>Saved</h1>
    <SavedOrgsTab savedOrgs={savedOrgs} savedLoading={savedLoading} />
  </div>
);

export default GivingSavedPage;
