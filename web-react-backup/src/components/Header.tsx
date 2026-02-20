import React from 'react';

const style: Record<string, React.CSSProperties> = {
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '16px 32px',
    background: 'var(--bg-sidebar)',
    borderBottom: '1px solid var(--border-color)',
  },
  logo: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  logoImg: {
    height: 32,
    objectFit: 'contain' as const,
  },
  title: {
    fontSize: 18,
    fontWeight: 600,
    color: 'var(--text-primary)',
  },
  subtitle: {
    fontSize: 12,
    color: 'var(--text-secondary)',
  },
  badge: {
    padding: '4px 12px',
    borderRadius: 20,
    background: 'var(--accent-gold)',
    color: '#000',
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: 0.5,
  },
};

export default function Header() {
  return (
    <header style={style.header}>
      <div style={style.logo}>
        <img src="/logo_ntt.png" alt="NTT DATA" style={style.logoImg} />
        <div>
          <div style={style.title}>Framework para Testing de UI con IA</div>
          <div style={style.subtitle}>NTT DATA QS</div>
        </div>
      </div>
    </header>
  );
}
