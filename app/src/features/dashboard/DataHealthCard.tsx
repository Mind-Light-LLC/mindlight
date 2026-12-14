import React, { useState, useEffect } from 'react';
import { dashboardApi } from '@api';
import {
  FaImage,
  FaGlobe,
  FaFileAlt,
  FaUser,
  FaCheckCircle,
  FaExclamationTriangle,
} from 'react-icons/fa';

/**
 * Data Health Card
 * Tracks completeness of nonprofit data fields: logos, websites, descriptions, EDs
 */
const DataHealthCard = () => {
  const [health, setHealth] = useState({
    total: 0,
    logos: 0,
    websites: 0,
    descriptions: 0,
    executives: 0,
    loading: true,
  });

  useEffect(() => {
    fetchHealth();
  }, []);

  const fetchHealth = async () => {
    try {
      // Fetch all nonprofits with relevant fields
      const { data, error } = await dashboardApi.queryNonprofits((q) =>
        q
          .select('id, logo_url, website_url, description, executive_director')
          .eq('status', 'active'),
      );

      if (error) throw error;

      const total = data.length;
      const logos = data.filter((n) => n.logo_url && n.logo_url.length > 10).length;
      const websites = data.filter((n) => n.website_url && n.website_url.length > 5).length;
      const descriptions = data.filter((n) => n.description && n.description.length > 50).length;
      const executives = data.filter(
        (n) => n.executive_director && n.executive_director.length > 2,
      ).length;

      setHealth({ total, logos, websites, descriptions, executives, loading: false });
    } catch (err) {
      console.error('DataHealth fetch error:', err);
      setHealth((prev) => ({ ...prev, loading: false }));
    }
  };

  const getPercentage = (count) =>
    health.total > 0 ? Math.round((count / health.total) * 100) : 0;

  const getHealthColor = (pct) => {
    if (pct >= 80) return '#2ecc71';
    if (pct >= 50) return '#f1c40f';
    return '#e74c3c';
  };

  const HealthBar = ({ label, count, icon, color }) => {
    const pct = getPercentage(count);
    const barColor = getHealthColor(pct);

    return (
      <div style={{ marginBottom: '1.2rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ color: color || '#D4AF37' }}>{icon}</span>
            <span
              style={{
                fontSize: '0.75rem',
                textTransform: 'uppercase',
                letterSpacing: '1px',
                color: '#aaa',
              }}
            >
              {label}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#fff' }}>
              {count.toLocaleString()}
            </span>
            <span style={{ fontSize: '0.7rem', color: barColor, fontWeight: 'bold' }}>
              ({pct}%)
            </span>
          </div>
        </div>
        <div
          style={{
            background: '#1a1a1a',
            borderRadius: '4px',
            height: '8px',
            overflow: 'hidden',
            border: '1px solid #333',
          }}
        >
          <div
            style={{
              width: `${pct}%`,
              height: '100%',
              background: `linear-gradient(90deg, ${barColor}, ${barColor}88)`,
              transition: 'width 0.5s ease-out',
              borderRadius: '4px',
            }}
          />
        </div>
      </div>
    );
  };

  if (health.loading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: '#666' }}>
        Loading health metrics...
      </div>
    );
  }

  // Calculate overall health score
  const overallScore = Math.round(
    (getPercentage(health.logos) +
      getPercentage(health.websites) +
      getPercentage(health.descriptions) +
      getPercentage(health.executives)) /
      4,
  );

  return (
    <div
      style={{
        background: 'rgba(0,0,0,0.4)',
        padding: '1.5rem',
        borderRadius: '12px',
        border: '1px solid #333',
      }}
    >
      {/* Header with Overall Score */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.5rem',
          paddingBottom: '1rem',
          borderBottom: '1px solid #222',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.65rem',
              textTransform: 'uppercase',
              letterSpacing: '2px',
              color: '#666',
              marginBottom: '0.3rem',
            }}
          >
            REGISTRY HEALTH INDEX
          </div>
          <div style={{ fontSize: '0.9rem', color: '#D4AF37', fontWeight: 'bold' }}>
            {health.total.toLocaleString()} Organizations
          </div>
        </div>
        <div
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '50%',
            background: `conic-gradient(${getHealthColor(overallScore)} ${overallScore * 3.6}deg, #222 0deg)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              background: '#0a0a0a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'column',
            }}
          >
            <span
              style={{
                fontSize: '1.1rem',
                fontWeight: 'bold',
                color: getHealthColor(overallScore),
              }}
            >
              {overallScore}
            </span>
            <span style={{ fontSize: '0.5rem', color: '#666' }}>SCORE</span>
          </div>
        </div>
      </div>

      {/* Health Bars */}
      <HealthBar label="Logos" count={health.logos} icon={<FaImage />} color="#9b59b6" />
      <HealthBar label="Websites" count={health.websites} icon={<FaGlobe />} color="#3498db" />
      <HealthBar
        label="Descriptions"
        count={health.descriptions}
        icon={<FaFileAlt />}
        color="#2ecc71"
      />
      <HealthBar
        label="Executive Directors"
        count={health.executives}
        icon={<FaUser />}
        color="#e67e22"
      />

      {/* Quick Stats Footer */}
      <div
        style={{
          marginTop: '1.5rem',
          paddingTop: '1rem',
          borderTop: '1px solid #222',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.5rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.7rem',
            color: '#666',
          }}
        >
          <FaCheckCircle style={{ color: '#2ecc71' }} />
          <span>
            Complete Records:{' '}
            {health.logos > 0 ? Math.min(health.logos, health.websites, health.descriptions) : 0}
          </span>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.7rem',
            color: '#666',
          }}
        >
          <FaExclamationTriangle style={{ color: '#e74c3c' }} />
          <span>Missing Logos: {health.total - health.logos}</span>
        </div>
      </div>
    </div>
  );
};

export default DataHealthCard;
