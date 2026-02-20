import React, { useEffect, useState } from 'react';
import { useApi } from '../hooks/useApi.ts';

const s: Record<string, React.CSSProperties> = {
  page: { maxWidth: 960 },
  welcome: {
    fontSize: 28,
    fontWeight: 700,
    marginBottom: 8,
  },
  sub: {
    color: 'var(--text-secondary)',
    fontSize: 15,
    marginBottom: 32,
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: 16,
    marginBottom: 32,
  },
  stat: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-color)',
    borderRadius: 'var(--radius-md)',
    padding: 20,
  },
  statLabel: {
    fontSize: 12,
    color: 'var(--text-muted)',
    marginBottom: 6,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 700,
  },
  quickActions: {
    display: 'flex',
    gap: 12,
    flexWrap: 'wrap' as const,
  },
  action: {
    padding: '12px 24px',
    borderRadius: 'var(--radius-sm)',
    fontSize: 14,
    fontWeight: 500,
    border: 'none',
    cursor: 'pointer',
    transition: 'opacity 0.15s',
  },
};

interface DashboardPageProps {
  onNavigate: (page: string) => void;
}

export default function DashboardPage({ onNavigate }: DashboardPageProps) {
  const api = useApi();
  const [reportCount, setReportCount] = useState(0);
  const [assetCount, setAssetCount] = useState(0);
  const [config, setConfig] = useState<any>(null);

  useEffect(() => {
    api.get<any[]>('/reports').then(r => setReportCount(r.length)).catch(() => {});
    api.get<any[]>('/assets').then(a => setAssetCount(a.length)).catch(() => {});
    api.get<any>('/config').then(setConfig).catch(() => {});
  }, []);

  return (
    <div style={s.page}>
      <div style={s.welcome}>Dashboard UI Testing</div>
      <div style={s.sub}>
        Resumen de uso y configuración del framework
      </div>

      <div style={s.grid}>
        <div style={s.stat}>
          <div style={s.statLabel}>Reportes Generados</div>
          <div style={s.statValue}>{reportCount}</div>
        </div>
        <div style={s.stat}>
          <div style={s.statLabel}>Archivos Gestionados</div>
          <div style={s.statValue}>{assetCount}</div>
        </div>
        <div style={s.stat}>
          <div style={s.statLabel}>Motor IA</div>
          <div style={{ ...s.statValue, fontSize: 18 }}>{config?.engine?.toUpperCase() || '...'}</div>
        </div>
        <div style={s.stat}>
          <div style={s.statLabel}>Modo de Revisión</div>
          <div style={{ ...s.statValue, fontSize: 18 }}>{config?.comparisonMode || '...'}</div>
        </div>
      </div>

      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 12 }}>Acciones Rápidas</div>
      <div style={s.quickActions}>
        <button
          style={{ ...s.action, background: 'var(--accent-blue)', color: '#fff' }}
          onClick={() => onNavigate('audit')}
        >
          Iniciar Test UI
        </button>
        <button
          style={{ ...s.action, background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}
          onClick={() => onNavigate('assets')}
        >
          Gestionar Archivos
        </button>
        <button
          style={{ ...s.action, background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}
          onClick={() => onNavigate('reports')}
        >
          Ver Reportes
        </button>
        <button
          style={{ ...s.action, background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border-color)' }}
          onClick={() => onNavigate('settings')}
        >
          Configuración
        </button>
      </div>
    </div>
  );
}
