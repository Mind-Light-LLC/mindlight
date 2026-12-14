import React, { useState, useEffect } from 'react';
import { Database, HeartPulse } from 'lucide-react';
import { checkSystemHealth } from '@utils/systemHealth';
import { StatTile } from '@components/ui/StatTile';

interface SystemHealthState {
  database: string;
  latency: string | number;
  status: string;
}

const SystemVitalsCard = () => {
  const [health, setHealth] = useState<SystemHealthState>({
    database: 'Checking...',
    latency: 0,
    status: 'neutral',
  });

  const refreshHealth = async () => {
    const result = await checkSystemHealth();
    setHealth({
      database: result.database.toUpperCase(),
      latency: `${result.latency}ms`,
      status: result.database === 'online' ? 'success' : 'warning',
    });
  };

  useEffect(() => {
    refreshHealth();
    const interval = setInterval(refreshHealth, 30000); // Check every 30s
    return () => clearInterval(interval);
  }, []);

  const getStatusColor = () => {
    if (health.database === 'ONLINE') return '#27AE60';
    if (health.database === 'DEGRADED') return '#E2B13C';
    return '#E74C3C';
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
      <StatTile
        icon={Database}
        label="DB status"
        value={health.database}
        accent={getStatusColor()}
        subValue="Supabase cluster"
      />
      <StatTile
        icon={HeartPulse}
        label="Latency"
        value={health.latency}
        accent="var(--ml-color-info, #3498DB)"
        subValue={
          parseInt(String(health.latency)) < 100 ? 'Network pulse optimal' : 'Network pulse high'
        }
        alert={!(parseInt(String(health.latency)) < 100)}
      />
    </div>
  );
};

export default SystemVitalsCard;
