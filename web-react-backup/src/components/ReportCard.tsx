import React from 'react';

const style: Record<string, React.CSSProperties> = {
  card: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-color)',
    borderRadius: 'var(--radius-md)',
    padding: 20,
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
    transition: 'border-color 0.2s',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  name: {
    fontSize: 13,
    fontWeight: 500,
    color: 'var(--text-primary)',
    wordBreak: 'break-all' as const,
  },
  badge: {
    padding: '2px 8px',
    borderRadius: 12,
    fontSize: 11,
    fontWeight: 600,
    flexShrink: 0,
  },
  meta: {
    fontSize: 12,
    color: 'var(--text-muted)',
  },
  actions: {
    display: 'flex',
    gap: 8,
  },
  btn: {
    padding: '6px 14px',
    borderRadius: 'var(--radius-sm)',
    fontSize: 12,
    fontWeight: 500,
    border: '1px solid var(--border-color)',
    background: 'transparent',
    color: 'var(--text-secondary)',
    transition: 'all 0.15s',
  },
  btnPrimary: {
    background: 'var(--accent-blue)',
    borderColor: 'var(--accent-blue)',
    color: '#fff',
  },
  btnDanger: {
    borderColor: 'var(--status-fail)',
    color: 'var(--status-fail)',
  },
};

interface ReportCardProps {
  name: string;
  size: number;
  modified: string;
  mode: string;
  engine: string;
  onView: () => void;
  onDownload: () => void;
  onDelete: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ReportCard({ name, size, modified, mode, engine, onView, onDownload, onDelete }: ReportCardProps) {
  const modeColor = mode === 'visual' ? 'var(--accent-gold)' : 'var(--accent-blue)';
  return (
    <div style={style.card}>
      <div style={style.header}>
        <div style={style.name}>{name}</div>
        <span style={{ ...style.badge, background: `${modeColor}22`, color: modeColor }}>
          {mode}
        </span>
      </div>
      <div style={style.meta}>
        {formatSize(size)} &middot; {engine.toUpperCase()} &middot; {new Date(modified).toLocaleString()}
      </div>
      <div style={style.actions}>
        <button style={{ ...style.btn, ...style.btnPrimary }} onClick={onView}>Ver</button>
        <button style={style.btn} onClick={onDownload}>Descargar</button>
        <button style={{ ...style.btn, ...style.btnDanger }} onClick={onDelete}>Eliminar</button>
      </div>
    </div>
  );
}
