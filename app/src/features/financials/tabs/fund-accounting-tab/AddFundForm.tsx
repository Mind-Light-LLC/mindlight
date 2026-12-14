import { motion, AnimatePresence } from 'framer-motion';
import CustomSelect from '@components/ui/CustomSelect';
import DatePicker from '@components/ui/DatePicker';

import { FINANCIAL_NEUTRAL_SURFACE, FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
interface NewFund {
  name: string;
  type: string;
  balance: string;
  expires: string;
}

interface AddFundFormProps {
  showAddFund: boolean;
  setShowAddFund: (value: boolean) => void;
  newFund: NewFund;
  setNewFund: (value: NewFund) => void;
  handleAddFund: () => void;
  isSaving: boolean;
}

const AddFundForm = ({
  showAddFund,
  setShowAddFund,
  newFund,
  setNewFund,
  handleAddFund,
  isSaving,
}: AddFundFormProps) => {
  return (
    <AnimatePresence>
      {showAddFund && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          style={{ marginBottom: '1.25rem', overflow: 'hidden' }}
        >
          <div
            style={{
              background: FINANCIAL_NEUTRAL_SURFACE.background,
              borderRadius: '12px',
              padding: '1.25rem',
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '2fr 1fr 1fr 1fr',
                gap: '1rem',
                marginBottom: '1rem',
              }}
            >
              <div>
                <label
                  style={{
                    fontSize: '0.7rem',
                    color: 'var(--ml-color-text-muted, #888)',
                    display: 'block',
                    marginBottom: '0.3rem',
                  }}
                >
                  FUND NAME
                </label>
                <input
                  type="text"
                  placeholder="e.g., Youth Programs"
                  value={newFund.name}
                  onChange={(e) => setNewFund({ ...newFund, name: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    border: '1px solid var(--ml-color-border-subtle, #ddd)',
                    borderRadius: '8px',
                    fontSize: '0.9rem',
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: '0.7rem',
                    color: 'var(--ml-color-text-muted, #888)',
                    display: 'block',
                    marginBottom: '0.3rem',
                  }}
                >
                  TYPE
                </label>
                <CustomSelect
                  value={newFund.type}
                  onChange={(e) => setNewFund({ ...newFund, type: e.target.value })}
                  style={{
                    width: '100%',
                  }}
                >
                  <option value="unrestricted">Without Donor Restrictions (Unrestricted)</option>
                  <option value="temporarily">With Donor Restrictions (Time/Purpose)</option>
                  <option value="permanently">With Donor Restrictions (Perpetual)</option>
                </CustomSelect>
              </div>
              <div>
                <label
                  style={{
                    fontSize: '0.7rem',
                    color: 'var(--ml-color-text-muted, #888)',
                    display: 'block',
                    marginBottom: '0.3rem',
                  }}
                >
                  BALANCE
                </label>
                <input
                  type="text"
                  placeholder="$0"
                  value={newFund.balance}
                  onChange={(e) => setNewFund({ ...newFund, balance: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.75rem',
                    border: '1px solid var(--ml-color-border-subtle, #ddd)',
                    borderRadius: '8px',
                    fontSize: '0.9rem',
                  }}
                />
              </div>
              <div>
                <label
                  style={{
                    fontSize: '0.7rem',
                    color: 'var(--ml-color-text-muted, #888)',
                    display: 'block',
                    marginBottom: '0.3rem',
                  }}
                >
                  EXPIRES (optional)
                </label>
                <DatePicker
                  value={newFund.expires}
                  onChange={(value) => setNewFund({ ...newFund, expires: value })}
                  style={{
                    width: '100%',
                    fontSize: '0.9rem',
                  }}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <button
                onClick={handleAddFund}
                disabled={isSaving}
                style={{
                  padding: '0.6rem 1.25rem',
                  background: isSaving
                    ? FINANCIAL_NEUTRAL_SURFACE.background
                    : FINANCIAL_TAB_ACCENT,
                  color: '#fff',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '700',
                  fontSize: '0.8rem',
                  cursor: isSaving ? 'not-allowed' : 'pointer',
                }}
              >
                {isSaving ? 'Saving...' : 'Save Fund'}
              </button>
              <button
                onClick={() => setShowAddFund(false)}
                style={{
                  padding: '0.6rem 1.25rem',
                  background: FINANCIAL_NEUTRAL_SURFACE.background,
                  color: 'var(--ml-color-text-muted, #666)',
                  border: 'none',
                  borderRadius: '8px',
                  fontWeight: '700',
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AddFundForm;
