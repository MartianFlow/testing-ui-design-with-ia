import React from 'react';

interface Step {
  step: number;
  label: string;
  done: boolean;
  active: boolean;
}

const style: Record<string, React.CSSProperties> = {
  wrapper: {
    display: 'flex',
    flexDirection: 'column',
    gap: 0,
  },
  step: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 16,
    padding: '12px 0',
    position: 'relative',
  },
  dotWrapper: {
    position: 'relative' as const,
    width: 36,
    height: 36,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: 12,
    fontWeight: 600,
    flexShrink: 0,
    border: '2px solid var(--border-color)',
    background: 'var(--bg-card)',
    color: 'var(--text-muted)',
    zIndex: 1,
  },
  dotDone: {
    background: 'var(--status-pass)',
    borderColor: 'var(--status-pass)',
    color: '#fff',
  },
  dotActive: {
    background: 'var(--status-running)',
    borderColor: 'var(--status-running)',
    color: '#000',
  },
  spinnerRing: {
    position: 'absolute' as const,
    inset: 0,
    borderRadius: '50%',
    border: '3px solid transparent',
    borderTopColor: 'var(--status-running)',
    borderRightColor: 'var(--accent-gold-hover)',
    animation: 'spin 1s linear infinite',
  },
  line: {
    position: 'absolute' as const,
    left: 17,
    top: 48,
    bottom: -12,
    width: 2,
    background: 'var(--border-color)',
  },
  lineDone: {
    background: 'var(--status-pass)',
  },
  label: {
    fontSize: 14,
    color: 'var(--text-secondary)',
    paddingTop: 8,
  },
  labelActive: {
    color: 'var(--text-primary)',
    fontWeight: 500,
  },
  labelDone: {
    color: 'var(--status-pass)',
  },
  activeLabel: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: 4,
    paddingTop: 4,
  },
  processingHint: {
    fontSize: 11,
    color: 'var(--status-running)',
    fontWeight: 400,
    letterSpacing: 0.3,
  },
};

interface ProgressStepperProps {
  currentStep: number;
  totalSteps: number;
  labels: string[];
  completed?: boolean;
}

export default function ProgressStepper({ currentStep, totalSteps, labels, completed }: ProgressStepperProps) {
  const steps: Step[] = Array.from({ length: totalSteps }, (_, i) => ({
    step: i + 1,
    label: labels[i] || `Paso ${i + 1}`,
    done: completed ? true : i + 1 < currentStep,
    active: completed ? false : i + 1 === currentStep,
  }));

  return (
    <div style={style.wrapper}>
      <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @keyframes dotPulse { 0%,100% { box-shadow: 0 0 0 0 rgba(240,179,35,0.4); } 50% { box-shadow: 0 0 0 8px rgba(240,179,35,0); } }
      `}</style>
      {steps.map((s, i) => (
        <div key={s.step} style={style.step}>
          <div style={style.dotWrapper}>
            {s.active && <div style={style.spinnerRing} />}
            <div
              style={{
                ...style.dot,
                ...(s.done ? style.dotDone : {}),
                ...(s.active ? { ...style.dotActive, animation: 'dotPulse 2s ease-in-out infinite' } : {}),
              }}
            >
              {s.done ? '✓' : s.step}
            </div>
          </div>
          {i < steps.length - 1 && (
            <div style={{ ...style.line, ...(s.done ? style.lineDone : {}) }} />
          )}
          {s.active ? (
            <div style={style.activeLabel}>
              <div style={{ ...style.label, ...style.labelActive, paddingTop: 0 }}>{s.label}</div>
              <div style={style.processingHint}>Procesando... por favor espera</div>
            </div>
          ) : (
            <div
              style={{
                ...style.label,
                ...(s.done ? style.labelDone : {}),
              }}
            >
              {s.label}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
