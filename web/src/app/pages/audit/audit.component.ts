import { Component, inject, OnInit, OnDestroy, signal, computed } from '@angular/core';
import { Subscription } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { SseService } from '../../services/sse.service';
import { TestEngineResult } from '../../models/types';
import { ProgressStepperComponent } from '../../components/progress-stepper/progress-stepper.component';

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

@Component({
  selector: 'app-audit',
  standalone: true,
  imports: [ProgressStepperComponent],
  templateUrl: './audit.component.html',
  styleUrl: './audit.component.scss',
})
export class AuditComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly sse = inject(SseService);
  private sseSub: Subscription | null = null;

  state = signal<string>('idle');
  currentStep = signal(0);
  targetUrl = signal('');
  logs = signal<string[]>([]);
  resultData = signal<TestEngineResult | null>(null);
  errorMsg = signal('');

  readonly stepLabels = STEP_LABELS;

  sseActive = computed(() => {
    const s = this.state();
    return s === 'running' || s === 'waiting-navigation';
  });

  canStart = computed(() => {
    const s = this.state();
    return s === 'idle' || s === 'completed' || s === 'error';
  });

  ngOnInit() {
    this.api.get<any>('/audit/status').subscribe({
      next: status => {
        if (status.state === 'running' || status.state === 'waiting-navigation') {
          this.state.set(status.state);
          this.connectSSE();
        }
      },
    });
  }

  ngOnDestroy() {
    this.disconnectSSE();
  }

  private connectSSE() {
    this.disconnectSSE();
    this.sseSub = this.sse.connect('/api/audit/progress').subscribe(event => {
      switch (event.type) {
        case 'message':
          this.currentStep.set(event.data.step);
          this.state.set(event.data.state);
          this.logs.update(prev => [...prev, `[${event.data.step}/${event.data.totalSteps}] ${event.data.label}`]);
          break;
        case 'log':
          this.logs.update(prev => [...prev, event.data.message]);
          if (event.data.message?.includes('Navega manualmente')) {
            this.state.set('waiting-navigation');
          }
          break;
        case 'complete':
          this.state.set('completed');
          this.resultData.set(event.data);
          this.logs.update(prev => [...prev, `Tests de UI completados! PDF: ${event.data.pdfName}`]);
          this.disconnectSSE();
          break;
        case 'error':
          this.state.set('error');
          this.errorMsg.set(event.data.error);
          this.disconnectSSE();
          break;
      }
    });
  }

  private disconnectSSE() {
    this.sseSub?.unsubscribe();
    this.sseSub = null;
  }

  startAudit() {
    this.logs.set([]);
    this.resultData.set(null);
    this.errorMsg.set('');
    this.currentStep.set(0);

    const url = this.targetUrl();
    this.api.post<any>('/audit/start', {
      targetUrl: url || undefined,
      headless: !!url,
    }).subscribe({
      next: () => {
        this.state.set('running');
        this.connectSSE();
      },
      error: (err) => {
        this.errorMsg.set(err.error?.error || err.message);
        this.state.set('error');
      },
    });
  }

  continueAudit() {
    this.api.post('/audit/continue').subscribe({
      next: () => this.state.set('running'),
      error: (err) => this.errorMsg.set(err.error?.error || err.message),
    });
  }

  abortAudit() {
    this.api.post('/audit/abort').subscribe({
      next: () => {
        this.state.set('idle');
        this.currentStep.set(0);
        this.resultData.set(null);
        this.logs.update(prev => [...prev, 'Test cancelado']);
        this.disconnectSSE();
      },
    });
  }

  getReportUrl(name: string): string {
    return `/api/reports/${encodeURIComponent(name)}`;
  }
}
