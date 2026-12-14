/**
 * OurData — orchestrator component.
 *
 * Refactored from 766 → ~130 lines by extracting:
 * - our-data/constants.js (DATA_SOURCES registry)
 * - our-data/DataConstellation.jsx (canvas 3D visualization)
 * - our-data/SourceAccordion.jsx (expandable source details)
 * - our-data/DataPipelineInteractive.jsx (6-step pipeline)
 */
import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { FaDatabase, FaMapMarkerAlt, FaBuilding, FaGlobe, FaShieldAlt } from 'react-icons/fa';
import { fetchPublicDataStats } from '@api';

import { DATA_SOURCES } from './our-data/constants';
import DataConstellation from './our-data/DataConstellation';
import SourceAccordion from './our-data/SourceAccordion';
import DataPipelineInteractive from './our-data/DataPipelineInteractive';

const OurData = () => {
  const [stats, setStats] = useState({
    total: 0,
    verified: 0,
    geocoded: 0,
    withEmbeddings: 0,
    lastUpdated: null,
  });
  const [loading, setLoading] = useState(true);
  const [openSources, setOpenSources] = useState({});

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const { total, verified, geocoded, withEmbeddings } = await fetchPublicDataStats();
        setStats({
          total,
          verified,
          geocoded,
          withEmbeddings,
          lastUpdated: new Date(),
        });
      } catch (e) {
        console.error('Stats fetch error:', e);
      }
      setLoading(false);
    };
    fetchStats();
  }, []);

  const totalSources = useMemo(
    () => DATA_SOURCES.reduce((sum, cat) => sum + cat.sources.length, 0),
    [],
  );
  const toggleSource = (catIdx, srcIdx) => {
    const key = `${catIdx}-${srcIdx}`;
    setOpenSources((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const dataPoints = [
    {
      label: 'Organizations',
      value: loading ? '...' : stats.total.toLocaleString(),
      icon: FaBuilding,
      color: '#D4AF37',
      description: 'Indexed from public records',
    },
    {
      label: 'Geocoded',
      value: loading ? '...' : stats.geocoded.toLocaleString(),
      icon: FaMapMarkerAlt,
      color: '#E57373',
      description: 'Mapped to coordinates',
    },
    {
      label: 'Data Sources',
      value: totalSources,
      icon: FaDatabase,
      color: '#7EB5A6',
      description: 'Public & institutional',
    },
    {
      label: 'Countries',
      value: '12+',
      icon: FaGlobe,
      color: '#9B7EDE',
      description: 'US, Central America & growing',
    },
  ];

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#0a0a0a',
        color: '#fff',
        fontFamily: '"Manrope", sans-serif',
        paddingTop: '160px',
        paddingBottom: '120px',
      }}
    >
      <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '0 2rem' }}>
        {/* Hero */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          style={{ textAlign: 'center', marginBottom: '4rem' }}
        >
          <div
            style={{
              width: '80px',
              height: '80px',
              borderRadius: '24px',
              background: 'rgba(212,175,55,0.05)',
              border: '1px solid rgba(212,175,55,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 3rem',
              boxShadow: '0 20px 40px rgba(0,0,0,0.4)',
            }}
          >
            <FaDatabase size={32} color="#D4AF37" />
          </div>
          <h1
            style={{
              fontSize: 'clamp(2rem, 5vw, 3.5rem)',
              fontWeight: '200',
              marginBottom: '1.5rem',
              letterSpacing: '0.05em',
              color: '#D4AF37',
            }}
          >
            Our Data
          </h1>
          <div
            style={{ height: '2px', width: '60px', background: '#D4AF37', margin: '0 auto 3rem' }}
          />
          <p
            style={{
              fontSize: '1.2rem',
              color: '#888',
              maxWidth: '750px',
              margin: '0 auto',
              lineHeight: 1.8,
              fontWeight: '400',
            }}
          >
            Every organization on Mind Light is sourced from{' '}
            <strong style={{ color: '#fff' }}>public records and institutional databases</strong>.
            We don&apos;t rely on self-reported profiles. We go to the source — IRS filings, state
            registries, and verified public records — then use AI to organize it into something
            useful.
          </p>
        </motion.div>

        <DataConstellation />

        {/* Stats Grid */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '2rem',
            marginBottom: '6rem',
          }}
        >
          {dataPoints.map((point, idx) => (
            <motion.div
              key={idx}
              whileHover={{ scale: 1.02, y: -5 }}
              style={{
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.05)',
                borderRadius: '24px',
                padding: '2.5rem 1.5rem',
                textAlign: 'center',
              }}
            >
              <point.icon
                size={22}
                color={point.color}
                style={{ marginBottom: '1.5rem', opacity: 0.8 }}
              />
              <div
                style={{
                  fontSize: '2.5rem',
                  fontWeight: '800',
                  color: '#fff',
                  marginBottom: '0.75rem',
                  letterSpacing: '-0.02em',
                }}
              >
                {point.value}
              </div>
              <div
                style={{
                  fontSize: '0.7rem',
                  letterSpacing: '0.15em',
                  color: '#D4AF37',
                  marginBottom: '1rem',
                  fontWeight: '800',
                  textTransform: 'uppercase',
                }}
              >
                {point.label}
              </div>
              <div
                style={{ fontSize: '0.85rem', color: '#666', fontWeight: '500', lineHeight: 1.4 }}
              >
                {point.description}
              </div>
            </motion.div>
          ))}
        </motion.div>

        {/* Data Sources — Accordion */}
        <div style={{ marginBottom: '6rem' }}>
          <h2
            style={{
              fontSize: '0.75rem',
              letterSpacing: '0.2em',
              color: '#444',
              marginBottom: '1rem',
              textAlign: 'center',
              fontWeight: '800',
              textTransform: 'uppercase',
            }}
          >
            Where Our Data Comes From
          </h2>
          <p
            style={{
              textAlign: 'center',
              color: '#666',
              fontSize: '0.95rem',
              maxWidth: '600px',
              margin: '0 auto 3rem',
              lineHeight: 1.7,
            }}
          >
            Click any source to see exactly what we collect, how we receive it, and the legal basis
            for its use.
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3rem' }}>
            {DATA_SOURCES.map((category, catIdx) => {
              const CatIcon = category.icon;
              return (
                <motion.div
                  key={catIdx}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: catIdx * 0.1 }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '1rem',
                      marginBottom: '1rem',
                      paddingLeft: '0.5rem',
                    }}
                  >
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '12px',
                        background: `${category.color}15`,
                        border: `1px solid ${category.color}30`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <CatIcon size={18} color={category.color} />
                    </div>
                    <div>
                      <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#fff' }}>
                        {category.category}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#666' }}>
                        {category.sources.length} source{category.sources.length > 1 ? 's' : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {category.sources.map((source, srcIdx) => (
                      <SourceAccordion
                        key={srcIdx}
                        source={source}
                        color={category.color}
                        isOpen={!!openSources[`${catIdx}-${srcIdx}`]}
                        onToggle={() => toggleSource(catIdx, srcIdx)}
                      />
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        <DataPipelineInteractive />

        {/* Trust Statement */}
        <motion.div
          whileInView={{ opacity: 1, y: 0 }}
          initial={{ opacity: 0, y: 20 }}
          viewport={{ once: true }}
          style={{
            textAlign: 'center',
            background: 'rgba(212,175,55,0.02)',
            border: '1px solid rgba(212,175,55,0.1)',
            borderRadius: '32px',
            padding: '5rem 3rem',
          }}
        >
          <FaShieldAlt size={40} color="#D4AF37" style={{ marginBottom: '2rem', opacity: 0.8 }} />
          <h3
            style={{
              fontSize: '2rem',
              fontWeight: '200',
              marginBottom: '1.5rem',
              letterSpacing: '0.1em',
              color: '#fff',
            }}
          >
            INFRASTRUCTURE OF TRUST
          </h3>
          <p
            style={{
              fontSize: '1rem',
              color: '#888',
              maxWidth: '600px',
              margin: '0 auto 2rem',
              lineHeight: 1.8,
              fontWeight: '500',
            }}
          >
            We don&apos;t ask nonprofits to submit their own profiles. We go to the public record,
            verify it across multiple authoritative databases, and use AI to make it accessible.
            Every data point has a source. Every source has a legal basis.
          </p>
          <p
            style={{
              fontSize: '0.85rem',
              color: '#555',
              maxWidth: '500px',
              margin: '0 auto 3rem',
              lineHeight: 1.7,
            }}
          >
            Organizations can claim their profiles to add supplementary content like videos,
            campaign updates, and direct messaging — but the foundational data comes from us.
          </p>
          {stats.lastUpdated && (
            <div
              style={{
                fontSize: '0.7rem',
                color: '#444',
                letterSpacing: '0.2em',
                fontWeight: '800',
                textTransform: 'uppercase',
              }}
            >
              Last Synchronization: {stats.lastUpdated.toLocaleString()}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
};

export default OurData;
