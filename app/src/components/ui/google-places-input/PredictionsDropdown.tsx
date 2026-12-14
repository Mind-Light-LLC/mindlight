import React from 'react';
import ResultItem from './ResultItem';

interface PredictionsDropdownProps {
  predictions: any[];
  query: string;
  useGoogle: boolean;
  onSelect: (prediction: any) => void;
}

const PredictionsDropdown = ({
  predictions,
  query,
  useGoogle,
  onSelect,
}: PredictionsDropdownProps) => {
  return (
    <div
      style={{
        position: 'absolute',
        top: '100%',
        left: 0,
        right: 0,
        marginTop: '4px',
        background: '#fff',
        borderRadius: '14px',
        boxShadow: '0 12px 40px rgba(0,0,0,0.12)',
        maxHeight: '300px',
        overflowY: 'auto',
        border: '1px solid rgba(212,175,55,0.15)',
        zIndex: 200,
      }}
    >
      {predictions.map((p, idx) => (
        <ResultItem
          key={p.place_id || p.mapbox_id || idx}
          text={p.description}
          query={query}
          onClick={() => onSelect(p)}
          isLast={idx === predictions.length - 1}
        />
      ))}
      {/* API attribution */}
      <div
        style={{
          padding: '0.4rem 1rem',
          borderTop: '1px solid rgba(0,0,0,0.04)',
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
        }}
      >
        {useGoogle ? (
          <img
            src="https://developers.google.com/static/maps/documentation/images/powered_by_google_on_white.png"
            alt="Powered by Google"
            style={{ height: '14px', opacity: 0.6 }}
          />
        ) : (
          <span style={{ fontSize: '0.55rem', color: '#bbb', fontWeight: '600' }}>
            Powered by Mapbox
          </span>
        )}
      </div>
    </div>
  );
};

export default PredictionsDropdown;
