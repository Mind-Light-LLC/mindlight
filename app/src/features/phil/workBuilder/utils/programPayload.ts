const money = (value: string): number | null => {
  const n = Number(value.replace(/[$,]/g, '').trim());
  return Number.isFinite(n) && n > 0 ? n : null;
};

const numberOrNull = (value: string): number | null => {
  const n = Number(value.trim());
  return Number.isFinite(n) && n > 0 ? n : null;
};

const text = (values: Record<string, string>, key: string): string => values[key]?.trim() || '';

export function buildProgramCreatePayload(values: Record<string, string>): Record<string, unknown> {
  const name = text(values, 'name') || 'Untitled Program';
  const summary = text(values, 'summary');
  const details = {
    schemaVersion: 1,
    source: 'phil_work_builder',
    basics: {
      name,
      summary,
      category: text(values, 'category'),
      location: text(values, 'location'),
      startDate: text(values, 'startDate'),
      cadence: text(values, 'cadence'),
    },
    beneficiaries: {
      group: text(values, 'beneficiaryGroup'),
      eligibility: text(values, 'eligibility'),
      estimatedServed: numberOrNull(text(values, 'estimatedServed')),
      needStatement: text(values, 'needStatement'),
    },
    funding: {
      sources: text(values, 'fundingSources'),
      expectedRevenue: money(text(values, 'expectedRevenue')),
      fundingGap: money(text(values, 'fundingGap')),
    },
    expenses: {
      staff: money(text(values, 'staffExpense')),
      contractors: money(text(values, 'contractorExpense')),
      supplies: money(text(values, 'suppliesExpense')),
      facility: money(text(values, 'facilityExpense')),
      transportation: money(text(values, 'transportationExpense')),
      technology: money(text(values, 'technologyExpense')),
      notes: text(values, 'otherExpenseNotes'),
    },
    staffing: {
      owner: text(values, 'programOwner'),
      staffCount: numberOrNull(text(values, 'staffCount')),
      volunteersNeeded: numberOrNull(text(values, 'volunteersNeeded')),
      partnerOrganizations: text(values, 'partnerOrganizations'),
    },
    outcomes: {
      goals: text(values, 'goals'),
      successMetrics: text(values, 'successMetrics'),
      reportingCadence: text(values, 'reportingCadence'),
    },
    sourceDocuments: {
      pastedOverview: text(values, 'sourceDocumentText'),
    },
  };

  return {
    name,
    description: summary,
    summary,
    status: 'planning',
    workBuilderVersion: 2,
    programDetails: details,
  };
}
