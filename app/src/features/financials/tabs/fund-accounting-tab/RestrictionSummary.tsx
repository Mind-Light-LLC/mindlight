import { Landmark } from 'lucide-react';
import { ExplainThis } from '@components/ui/provenance';
import FinanceCard from '../../components/FinanceCard';
import cardStyles from '../../components/financeCard.module.css';
import { buildFundRegisterProvenance } from '../../utils/financeProvenance';
import { FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';
import { formatMoney } from './helpers';

interface RestrictionSummaryProps {
  /** Only render named-register totals when the register actually has funds. */
  hasNamedFunds: boolean;
  totals: {
    unrestricted: number;
    temporarily: number;
    permanently: number;
  };
  /** Rows in the register, for provenance. */
  fundCount?: number;
  /** True when spend is linked to funds, so outflows have been netted. */
  hasLinkedOutflows?: boolean;
}

/**
 * Named-fund register rollup. Hidden when the register is empty so $0 cannot
 * masquerade as a measured unrestricted balance.
 *
 * Three stat tiles with a provenance trigger floating above them until
 * 2026-09-14 (T376); now one card, the trigger beside its title, the three
 * figures in a row, beside the ledger-class card it is so often confused with.
 */
const RestrictionSummary = ({
  hasNamedFunds,
  totals,
  fundCount = 0,
  hasLinkedOutflows = false,
}: RestrictionSummaryProps) => {
  if (!hasNamedFunds) return null;

  // R6: these three went to boards with no way to interrogate them, and the
  // gap that matters (nothing is netted out yet) is stated in the panel rather
  // than discovered when someone spends against it.
  const provenance = buildFundRegisterProvenance({
    ...totals,
    fundCount,
    hasLinkedOutflows,
  });

  return (
    <FinanceCard
      icon={Landmark}
      title="Restriction by named fund"
      afterTitle={<ExplainThis provenance={provenance} accent={FINANCIAL_TAB_ACCENT} />}
      data-testid="restriction-summary"
    >
      <p className={cardStyles.utility}>
        Summed from the funds you named in the register. Outflows are not netted out yet.
      </p>
      <div className={cardStyles.figures}>
        <div className={cardStyles.figure}>
          <span>Without donor restrictions</span>
          <b>{formatMoney(totals.unrestricted)}</b>
          <small>From the named fund register</small>
        </div>
        <div className={cardStyles.figure}>
          <span>With restrictions, temporary</span>
          <b>{formatMoney(totals.temporarily)}</b>
          <small>Time or purpose restricted</small>
        </div>
        <div className={cardStyles.figure}>
          <span>With restrictions, permanent</span>
          <b>{formatMoney(totals.permanently)}</b>
          <small>Endowments and principal</small>
        </div>
      </div>
    </FinanceCard>
  );
};

export default RestrictionSummary;
