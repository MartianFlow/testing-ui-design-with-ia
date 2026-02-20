import React from 'react';

type Page = 'dashboard' | 'settings' | 'assets' | 'audit' | 'reports';

const NAV_ITEMS: { id: Page; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Inicio', icon: '◈' },
  { id: 'settings', label: 'Configuración', icon: '⚙' },
  { id: 'assets', label: 'Archivos', icon: '📁' },
  { id: 'audit', label: 'Testing', icon: '▶' },
  { id: 'reports', label: 'Reportes', icon: '📊' },
];

const style: Record<string, React.CSSProperties> = {
  sidebar: {
    width: 220,
    minHeight: '100%',
    background: 'var(--bg-sidebar)',
    borderRight: '1px solid var(--border-color)',
    padding: '24px 0',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '12px 24px',
    fontSize: 14,
    color: 'var(--text-secondary)',
    cursor: 'pointer',
    transition: 'all 0.15s',
    borderLeft: '3px solid transparent',
    background: 'transparent',
    width: '100%',
    textAlign: 'left' as const,
  },
  activeItem: {
    color: 'var(--accent-gold)',
    borderLeftColor: 'var(--accent-gold)',
    background: 'rgba(240, 179, 35, 0.08)',
  },
  icon: {
    fontSize: 16,
    width: 20,
    textAlign: 'center' as const,
  },
};

interface SidebarProps {
  active: Page;
  onChange: (page: Page) => void;
}

export default function Sidebar({ active, onChange }: SidebarProps) {
  return (
    <nav style={style.sidebar}>
      {NAV_ITEMS.map(item => (
        <button
          key={item.id}
          onClick={() => onChange(item.id)}
          style={{
            ...style.item,
            ...(active === item.id ? style.activeItem : {}),
          }}
        >
          <span style={style.icon}>{item.icon}</span>
          {item.label}
        </button>
      ))}
    </nav>
  );
}

export type { Page };
