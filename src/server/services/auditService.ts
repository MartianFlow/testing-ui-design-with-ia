import { AuditEngine } from '../../core/auditEngine.js';
import { RuntimeConfig, AuditState, TestEngineResult } from '../../types/index.js';
import { ProgressEmitter } from './progressEmitter.js';
import { Logger } from '../../utils/logger.js';

export class AuditService {
    private engine: AuditEngine | null = null;
    private state: AuditState = 'idle';
    private lastResult: TestEngineResult | null = null;
    private lastError: string | null = null;
    readonly progress = new ProgressEmitter();

    getStatus() {
        return {
            state: this.engine?.getState() || this.state,
            lastResult: this.lastResult,
            lastError: this.lastError,
        };
    }

    async start(config: RuntimeConfig): Promise<void> {
        if (this.engine && this.engine.getState() === 'running') {
            throw new Error('An audit is already running');
        }

        this.lastResult = null;
        this.lastError = null;
        this.state = 'running';

        this.engine = new AuditEngine(config);

        this.engine.on('progress', (p) => {
            this.progress.send(p);
        });

        this.engine.on('waiting-navigation', () => {
            this.progress.sendLog('Chrome abierto. Navega manualmente y haz clic en "Continuar".');
        });

        this.engine.on('complete', (result: TestEngineResult) => {
            this.lastResult = result;
            this.state = 'completed';
            this.progress.sendComplete({
                pdfName: result.pdfName,
                pdfPath: result.pdfPath,
                mode: result.mode,
            });
        });

        this.engine.on('error', (err: Error) => {
            this.lastError = err.message;
            this.state = 'error';
            this.progress.sendError(err.message);
        });

        // Run in background - don't await here so the HTTP response returns immediately
        this.engine.start().catch((err) => {
            this.lastError = err.message;
            this.state = 'error';
            this.progress.sendError(err.message);
            Logger.error('Audit failed:', err);
        });
    }

    continueNavigation() {
        if (!this.engine) throw new Error('No audit in progress');
        this.engine.continueAfterNavigation();
    }

    abort() {
        if (this.engine) {
            this.engine.abort();
            this.engine = null;
            this.state = 'idle';
            this.progress.closeAll();
        }
    }
}
