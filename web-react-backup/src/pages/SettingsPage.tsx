import React, { useEffect, useState } from 'react';
import { useApi } from '../hooks/useApi.ts';

const s: Record<string, React.CSSProperties> = {
  page: { maxWidth: 600 },
  title: { fontSize: 22, fontWeight: 700, marginBottom: 24 },
  card: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-color)',
    borderRadius: 'var(--radius-md)',
    padding: 24,
    display: 'flex',
    flexDirection: 'column',
    gap: 20,
  },
  field: { display: 'flex', flexDirection: 'column' as const, gap: 6 },
  label: { fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' },
  select: { width: '100%' },
  success: {
    fontSize: 13,
    color: 'var(--status-pass)',
    padding: '8px 16px',
    background: 'rgba(34,197,94,0.1)',
    borderRadius: 'var(--radius-sm)',
    textAlign: 'center' as const,
  },
  keyStatus: {
    fontSize: 12,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    color: 'var(--text-muted)',
  },
  btn: {
    padding: '10px 24px',
    borderRadius: 'var(--radius-sm)',
    fontSize: 14,
    fontWeight: 600,
    background: 'var(--accent-blue)',
    color: '#fff',
    border: 'none',
    cursor: 'pointer',
    alignSelf: 'flex-start',
  },
};

export default function SettingsPage() {
  const api = useApi();
  const [engine, setEngine] = useState('openai');
  const [mode, setMode] = useState('figma');
  const [hasOpenai, setHasOpenai] = useState(false);
  const [hasGemini, setHasGemini] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.get<any>('/config').then(cfg => {
      setEngine(cfg.engine);
      setMode(cfg.comparisonMode);
      setHasOpenai(cfg.hasOpenaiKey);
      setHasGemini(cfg.hasGeminiKey);
    }).catch(() => {});
  }, []);

  const save = async () => {
    await api.put('/config', { engine, comparisonMode: mode });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div style={s.page}>
      <div style={s.title}>Configuración</div>
      <div style={s.card}>
        <div style={s.field}>
          <label style={s.label}>Motor de IA</label>
          <select style={s.select} value={engine} onChange={e => setEngine(e.target.value)}>
            <option value="openai">OpenAI (GPT-4o)</option>
            <option value="gemini">Gemini (2.0 Flash)</option>
          </select>
          <div style={s.keyStatus}>
            <span style={{ color: hasOpenai ? 'var(--status-pass)' : 'var(--status-fail)' }}>●</span>
            Clave OpenAI {hasOpenai ? 'configurada' : 'no encontrada'}
            &nbsp;&middot;&nbsp;
            <span style={{ color: hasGemini ? 'var(--status-pass)' : 'var(--status-fail)' }}>●</span>
            Clave Gemini {hasGemini ? 'configurada' : 'no encontrada'}
          </div>
        </div>

        <div style={s.field}>
          <label style={s.label}>Modo de Comparación</label>
          <select style={s.select} value={mode} onChange={e => setMode(e.target.value)}>
            <option value="figma">Figma (Dual: Figma + Design System)</option>
            <option value="design-system">Design System (Solo tokens)</option>
            <option value="visual">Visual (Diff de píxeles + visión IA)</option>
          </select>
        </div>

        <button style={s.btn} onClick={save}>Guardar Cambios</button>

        {saved && <div style={s.success}>Configuración guardada</div>}
      </div>
    </div>
  );
}
