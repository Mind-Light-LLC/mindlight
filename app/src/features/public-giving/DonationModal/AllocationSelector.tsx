import React from 'react';

interface Classification {
  id: string;
  label: string;
  sub?: string;
}

interface AllocationSelectorProps {
  classifications: Classification[];
  selectedClassification: string;
  setSelectedClassification: (label: string) => void;
}

const AllocationSelector = ({
  classifications,
  selectedClassification,
  setSelectedClassification,
}: AllocationSelectorProps) => {
  return (
    <div style={{ marginBottom: '2rem' }}>
      <div
        style={{
          fontSize: '0.6rem',
          color: '#888',
          fontWeight: 'bold',
          marginBottom: '1rem',
          letterSpacing: '2px',
          fontFamily: 'Manrope, sans-serif',
        }}
      >
        SELECT ALLOCATION CATEGORY
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
        {classifications.map((cls) => (
          <div
            key={cls.id}
            onClick={() => setSelectedClassification(cls.label)}
            style={{
              padding: '0.6rem 0.8rem',
              borderRadius: '8px',
              border: selectedClassification === cls.label ? '2px solid #D4AF37' : '1px solid #333',
              background:
                selectedClassification === cls.label ? 'rgba(212, 175, 55, 0.1)' : 'transparent',
              cursor: 'pointer',
              transition: 'all 0.2s',
            }}
          >
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 'bold',
                color: selectedClassification === cls.label ? '#D4AF37' : '#F5EFE0',
              }}
            >
              {cls.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AllocationSelector;
