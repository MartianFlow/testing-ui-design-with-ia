import React, { useState, useCallback, useEffect } from 'react';
import { useApi } from '../hooks/useApi.ts';
import { useSSE } from '../hooks/useSSE.ts';
import ProgressStepper from '../components/ProgressStepper.tsx';

const STEP_LABELS = [
  'Validando configuración',
  'Iniciando navegador Chrome',
  'Navegando al destino',
  'Capturando screenshot',
  'Extrayendo estilos del DOM',
  'Comparando especificaciones',
  'Validando tokens',
  'Análisis y recomendaciones IA',
  'Generando reporte PDF',
  'Tests de UI completados',
];

const s: Record<string, React.CSSProperties> = {
  page: { maxWidth: 700 },
  title: { fontSize: 22, fontWeight: 700, marginBottom: 24 },
  card: {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-color)',
    borderRadius: 'var(--radius-md)',
    padding: 24,
    marginBottom: 20,
  },
  field: { display: 'flex', flexDirection: 'column' as const, gap: 6, marginBottom: 16 },
  label: { fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' },
  row: { display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16 },
  btn: {
    padding: '12px 28px',
    borderRadius: 'var(--radius-sm)',
    fontSize: 14,
    fontWeight: 600,
    border: 'none',
    cursor: 'pointer',
  },
  btnStart: {
    background: 'var(--accent-gold)',
    color: '#000',
  },
  btnContinue: {
    background: 'var(--accent-blue)',
    color: '#fff',
  },
  btnAbort: {
    background: 'transparent',
    border: '1px solid var(--status-fail)',
    color: 'var(--status-fail)',
  },
  status: {
    display: 'inline-block',
    padding: '4px 12px',
    borderRadius: 12,
    fontSize: 12,
    fontWeight: 600,
  },
  logs: {
    background: 'var(--bg-input)',
    borderRadius: 'var(--radius-sm)',
    padding: 16,
    maxHeight: 200,
    overflowY: 'auto' as const,
    fontSize: 12,
    fontFamily: 'monospace',
    color: 'var(--text-secondary)',
    lineHeight: 1.8,
  },
  result: {
    padding: 16,
    background: 'rgba(34,197,94,0.08)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--status-pass)',
  },
  error: {
    padding: 16,
    background: 'rgba(239,68,68,0.08)',
    borderRadius: 'var(--radius-sm)',
    border: '1px solid var(--status-fail)',
    color: 'var(--status-fail)',
    fontSize: 13,
  },
};

const statusColors: Record<string, string> = {
  idle: 'var(--text-muted)',
  running: 'var(--status-running)',
  'waiting-navigation': 'var(--accent-blue)',
  completed: 'var(--status-pass)',
  error: 'var(--status-fail)',
};

export default function AuditPage() {
  const api = useApi();
  const [state, setState] = useState<string>('idle');
  const [currentStep, setCurrentStep] = useState(0);
  const [targetUrl, setTargetUrl] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [resultData, setResultData] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Check initial status - only restore if actively running
  useEffect(() => {
    api.get<any>('/audit/status').then(status => {
      if (status.state === 'running' || status.state === 'waiting-navigation') {
        setState(status.state);
      }
    }).catch(() => {});
  }, []);

  const sseActive = state === 'running' || state === 'waiting-navigation';

  useSSE('/api/audit/progress', sseActive, {
    onMessage: (data) => {
      setCurrentStep(data.step);
      setState(data.state);
      setLogs(prev => [...prev, `[${data.step}/${data.totalSteps}] ${data.label}`]);
    },
    onLog: (message) => {
      setLogs(prev => [...prev, message]);
      if (message.includes('Navega manualmente')) {
        setState('waiting-navigation');
      }
    },
    onComplete: (data) => {
      setState('completed');
      setResultData(data);
      setLogs(prev => [...prev, `Tests de UI completados! PDF: ${data.pdfName}`]);
    },
    onError: (error) => {
      setState('error');
      setErrorMsg(error);
    },
  });

  const startAudit = useCallback(async () => {
    setLogs([]);
    setResultData(null);
    setErrorMsg('');
    setCurrentStep(0);
    try {
      await api.post('/audit/start', {
        targetUrl: targetUrl || undefined,
        headless: !!targetUrl,
      });
      setState('running');
    } catch (err: any) {
      setErrorMsg(err.message);
      setState('error');
    }
  }, [targetUrl]);

  const continueAudit = useCallback(async () => {
    try {
      await api.post('/audit/continue');
      setState('running');
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }, []);

  const abortAudit = useCallback(async () => {
    try {
      await api.post('/audit/abort');
      setState('idle');
      setCurrentStep(0);
      setResultData(null);
      setLogs(prev => [...prev, 'Test cancelado']);
    } catch { /* ignore */ }
  }, []);

  return (
    <div style={s.page}>
      <div style={s.title}>Ejecutar Testing</div>

      {/* Config */}
      <div style={s.card}>
        <div style={s.field}>
          <label style={s.label}>URL Destino (dejar vacío para navegación manual)</label>
          <input
            type="text"
            placeholder="https://tu-app.com/pagina"
            value={targetUrl}
            onChange={e => setTargetUrl(e.target.value)}
            disabled={sseActive}
            style={{ width: '100%' }}
          />
        </div>

        <div style={{ display: 'flex', gap: 12 }}>
          {state === 'idle' || state === 'completed' || state === 'error' ? (
            <button style={{ ...s.btn, ...s.btnStart }} onClick={startAudit}>
              Iniciar Test UI
            </button>
          ) : null}

          {state === 'waiting-navigation' && (
            <button style={{ ...s.btn, ...s.btnContinue }} onClick={continueAudit}>
              Continuar (Página Lista)
            </button>
          )}

          {sseActive && (
            <button style={{ ...s.btn, ...s.btnAbort }} onClick={abortAudit}>
              Cancelar
            </button>
          )}
        </div>
      </div>

      {/* Progress */}
      {currentStep > 0 && (
        <div style={s.card}>
          <ProgressStepper
            currentStep={currentStep}
            totalSteps={10}
            labels={STEP_LABELS}
            completed={state === 'completed'}
          />
        </div>
      )}

      {/* Result */}
      {state === 'completed' && resultData && (
        <div style={s.result}>
          <div style={{ fontWeight: 600, marginBottom: 8, color: 'var(--status-pass)' }}>
            Tests Completados Exitosamente
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Reporte: <strong>{resultData.pdfName}</strong> (modo {resultData.mode})
          </div>
          <a
            href={`/api/reports/${encodeURIComponent(resultData.pdfName)}`}
            target="_blank"
            rel="noreferrer"
            style={{ fontSize: 13, color: 'var(--accent-blue)', marginTop: 8, display: 'inline-block' }}
          >
            Abrir Reporte PDF
          </a>
        </div>
      )}

      {/* Error */}
      {state === 'error' && errorMsg && (
        <div style={s.error}>{errorMsg}</div>
      )}

      {/* Logs */}
      {logs.length > 0 && (
        <div style={{ ...s.card, marginTop: 20 }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Registro</div>
          <div style={s.logs}>
            {logs.map((log, i) => (
              <div key={i}>{log}</div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
