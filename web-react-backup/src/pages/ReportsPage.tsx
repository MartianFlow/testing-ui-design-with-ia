import React, { useEffect, useState, useCallback } from 'react';
import { useApi } from '../hooks/useApi.ts';
import ReportCard from '../components/ReportCard.tsx';

const s: Record<string, React.CSSProperties> = {
  page: { maxWidth: 960 },
  title: { fontSize: 22, fontWeight: 700, marginBottom: 24 },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: 16,
    marginBottom: 32,
  },
  empty: {
    textAlign: 'center' as const,
    padding: 48,
    color: 'var(--text-muted)',
    fontSize: 14,
  },
  viewer: {
    position: 'fixed' as const,
    inset: 0,
    background: 'rgba(0,0,0,0.8)',
    zIndex: 1000,
    display: 'flex',
    flexDirection: 'column',
  },
  viewerBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 24px',
    background: 'var(--bg-sidebar)',
    borderBottom: '1px solid var(--border-color)',
  },
  viewerTitle: { fontSize: 14, fontWeight: 500 },
  closeBtn: {
    padding: '6px 16px',
    borderRadius: 'var(--radius-sm)',
    fontSize: 13,
    background: 'var(--bg-card)',
    color: 'var(--text-primary)',
    border: '1px solid var(--border-color)',
    cursor: 'pointer',
  },
};

interface Report {
  name: string;
  size: number;
  modified: string;
  mode: string;
  engine: string;
}

export default function ReportsPage() {
  const api = useApi();
  const [reports, setReports] = useState<Report[]>([]);
  const [viewing, setViewing] = useState<string | null>(null);

  const load = useCallback(() => {
    api.get<Report[]>('/reports').then(setReports).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [load]);

  const deleteReport = async (name: string) => {
    await api.del(`/reports/${encodeURIComponent(name)}`);
    load();
  };

  return (
    <div style={s.page}>
      <div style={s.title}>Reportes</div>

      {reports.length === 0 ? (
        <div style={s.empty}>Aún no hay reportes. Ejecuta un testing para generar uno.</div>
      ) : (
        <div style={s.grid}>
          {reports.map(r => (
            <ReportCard
              key={r.name}
              {...r}
              onView={() => setViewing(r.name)}
              onDownload={() => {
                window.open(`/api/reports/${encodeURIComponent(r.name)}/download`, '_blank');
              }}
              onDelete={() => deleteReport(r.name)}
            />
          ))}
        </div>
      )}

      {/* PDF Viewer Overlay */}
      {viewing && (
        <div style={s.viewer}>
          <div style={s.viewerBar}>
            <span style={s.viewerTitle}>{viewing}</span>
            <button style={s.closeBtn} onClick={() => setViewing(null)}>Cerrar</button>
          </div>
          <iframe
            src={`/api/reports/${encodeURIComponent(viewing)}`}
            style={{ flex: 1, border: 'none', background: '#fff' }}
            title="Visor de PDF"
          />
        </div>
      )}
    </div>
  );
}
