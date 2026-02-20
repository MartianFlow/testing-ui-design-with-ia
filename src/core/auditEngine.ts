import { EventEmitter } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import { Config, validateConfig } from './config.js';
import { Logger } from '../utils/logger.js';
import { BrowserService } from './browserService.js';
import { CaptureService } from './captureService.js';
import { TokenValidator } from './tokenValidator.js';
import { parseFigmaCSS } from './figmaParser.js';
import { FigmaMatcher } from './figmaMatcher.js';
import { generatePDFReport } from '../utils/pdfGenerator.js';
import { generateVisualPDFReport } from '../utils/visualPdfGenerator.js';
import { GeminiAnalyzer } from '../analyzers/geminiAnalyzer.js';
import { OpenAIAnalyzer } from '../analyzers/openaiAnalyzer.js';
import { Analyzer } from '../analyzers/baseAnalyzer.js';
import { VisualComparator } from './visualComparator.js';
import { PromptUtils } from '../utils/promptUtils.js';
import {
    AuditResult, Finding, VisualDiffResult,
    RuntimeConfig, TestProgress, AuditState, TestEngineResult,
} from '../types/index.js';

function buildCssSummary(styles: any[]): string {
    const fonts = new Set<string>();
    const gaps = new Set<string>();
    const lines: string[] = [];

    for (const el of styles) {
        const s = el.styles || {};
        const tag = el.tag || '?';
        const cls = el.class ? `.${el.class.split(' ')[0]}` : '';
        const text = el.text ? ` "${el.text.slice(0, 40)}"` : '';
        const id = `<${tag}${cls}>${text}`;

        const props: string[] = [];
        if (s.font) { props.push(`font: ${s.font}`); fonts.add(s.font); }
        if (s.size) props.push(`size: ${s.size}`);
        if (s.weight) props.push(`weight: ${s.weight}`);
        if (s.color && s.color !== 'transparent') props.push(`color: ${s.color}`);
        if (s.bg && s.bg !== 'transparent') props.push(`bg: ${s.bg}`);
        if (s.gap && s.gap !== 'normal' && s.gap !== '0px') { props.push(`gap: ${s.gap}`); gaps.add(s.gap); }
        if (s.gap === '0px') { props.push(`gap: 0px`); gaps.add('0px'); }
        if (s.padding && s.padding !== '0px') props.push(`padding: ${s.padding}`);
        if (s.margin && s.margin !== '0px') props.push(`margin: ${s.margin}`);
        if (s.radius && s.radius !== '0px') props.push(`radius: ${s.radius}`);

        if (props.length > 0) {
            lines.push(`${id} → ${props.join(' | ')}`);
        }
    }

    return [
        `**Familias tipograficas encontradas**: ${[...fonts].join(', ') || 'ninguna'}`,
        `**Valores de gap encontrados**: ${[...gaps].join(', ') || 'ninguno'}`,
        `**Total elementos con estilos**: ${lines.length}`,
        '',
        '**Detalle por elemento:**',
        ...lines,
    ].join('\n');
}

export class AuditEngine extends EventEmitter {
    private state: AuditState = 'idle';
    private browserService: BrowserService | null = null;
    private captureService: CaptureService | null = null;
    private runtimeConfig: RuntimeConfig;

    constructor(runtimeConfig?: RuntimeConfig) {
        super();
        this.runtimeConfig = runtimeConfig || {
            engine: Config.engine,
            comparisonMode: Config.comparisonMode,
            headless: false,
        };
    }

    getState(): AuditState { return this.state; }

    private setState(s: AuditState) { this.state = s; }

    private emitProgress(step: number, totalSteps: number, label: string) {
        const p: TestProgress = { step, totalSteps, label, state: this.state };
        this.emit('progress', p);
        Logger.info(`[${step}/${totalSteps}] ${label}`);
    }

    private applyRuntimeConfig() {
        const rc = this.runtimeConfig;
        (Config as any).engine = rc.engine;
        (Config as any).comparisonMode = rc.comparisonMode;
        if (rc.openaiApiKey) (Config as any).openaiApiKey = rc.openaiApiKey;
        if (rc.geminiApiKey) (Config as any).geminiApiKey = rc.geminiApiKey;
    }

    /**
     * Start the test. If targetUrl is provided, navigates automatically.
     * If not, opens Chrome and waits for continueAfterNavigation().
     */
    async start(): Promise<TestEngineResult> {
        this.setState('running');
        this.applyRuntimeConfig();

        try {
            // Step 1: Validate
            this.emitProgress(1, 10, 'Validando configuración...');
            validateConfig();

            // Step 2: Launch browser
            this.emitProgress(2, 10, 'Iniciando navegador Chrome...');
            this.browserService = new BrowserService();
            const headless = this.runtimeConfig.headless && !!this.runtimeConfig.targetUrl;
            const page = await this.browserService.init(headless);
            this.captureService = new CaptureService(page);

            // Step 3: Navigate
            if (this.runtimeConfig.targetUrl) {
                this.emitProgress(3, 10, `Navegando a ${this.runtimeConfig.targetUrl}...`);
                await page.goto(this.runtimeConfig.targetUrl, { waitUntil: 'networkidle' });
                return await this.runAuditPipeline();
            } else {
                this.emitProgress(3, 10, 'Esperando navegación manual...');
                await page.goto('https://www.google.com');
                this.setState('waiting-navigation');
                this.emit('waiting-navigation');
                // Caller must call continueAfterNavigation()
                return await new Promise<TestEngineResult>((resolve, reject) => {
                    this.once('_continue', () => {
                        this.runAuditPipeline().then(resolve).catch(reject);
                    });
                    this.once('_abort', reject);
                });
            }
        } catch (error: any) {
            this.setState('error');
            this.emit('error', error);
            throw error;
        }
    }

    /** Called by the server when the user clicks "Continue" after manual navigation */
    continueAfterNavigation() {
        if (this.state !== 'waiting-navigation') return;
        this.setState('running');
        this.emit('_continue');
    }

    /** Abort the audit and close browser */
    abort() {
        this.setState('idle');
        this.emit('_abort', new Error('Audit aborted'));
        this.cleanup().catch(() => {});
    }

    private async runAuditPipeline(): Promise<TestEngineResult> {
        try {
            const mode = this.runtimeConfig.comparisonMode;

            // Step 4: Screenshot
            this.emitProgress(4, 10, 'Capturando screenshot...');
            const webScreenshotPath = await this.captureService!.captureScreenshot();

            let result: TestEngineResult;

            if (mode === 'visual') {
                result = await this.runVisualMode(webScreenshotPath);
            } else {
                result = await this.runTokenMode(webScreenshotPath, mode);
            }

            this.setState('completed');
            this.emitProgress(10, 10, 'Auditoría completada');
            this.emit('complete', result);
            return result;
        } finally {
            await this.cleanup();
        }
    }

    private async runVisualMode(webScreenshotPath: string): Promise<TestEngineResult> {
        const figmaImagePath = path.join(Config.paths.assets, Config.files.figmaImage);

        // Step 5: DOM styles for context
        this.emitProgress(5, 10, 'Capturando estilos CSS del DOM...');
        await this.captureService!.captureDesignSystemStyles();
        const webStylesPath = path.join(Config.paths.output, Config.files.webStyles);
        const webStyles = JSON.parse(fs.readFileSync(webStylesPath, 'utf-8'));
        const cssSummary = buildCssSummary(webStyles);

        // Step 6: Pixel comparison
        this.emitProgress(6, 10, 'Comparación pixel-a-pixel...');
        const comparator = new VisualComparator();
        const pixelResult = await comparator.compare(figmaImagePath, webScreenshotPath);

        // Step 7: AI analysis
        this.emitProgress(7, 10, 'Análisis semántico con IA...');
        const analyzer = this.createAnalyzer();
        const visualPrompt = PromptUtils.getVisualComparisonPrompt({
            matchPercentage: pixelResult.matchPercentage,
            mismatchPercentage: pixelResult.mismatchPercentage,
            totalPixels: pixelResult.totalPixels,
            mismatchCount: pixelResult.mismatchCount,
            regions: pixelResult.regions,
        }, cssSummary);

        const aiResult = await analyzer.analyzeVisualDiff(
            figmaImagePath, webScreenshotPath, pixelResult.diffImagePath, visualPrompt
        );

        // Step 8-9: Generate PDF
        this.emitProgress(8, 10, 'Generando reporte PDF...');
        const visualDiffResult: VisualDiffResult = {
            ...pixelResult,
            figmaImagePath,
            webScreenshotPath,
            aiDifferences: aiResult.differences,
            recommendations: aiResult.recommendations,
        };

        const pdfName = `visual-comparison-report-${Config.engine}-${Date.now()}.pdf`;
        const pdfPath = path.join(Config.paths.reports, pdfName);
        await generateVisualPDFReport(visualDiffResult, pdfPath);

        return { mode: 'visual', pdfPath, pdfName, visualResult: visualDiffResult };
    }

    private async runTokenMode(webScreenshotPath: string, mode: 'figma' | 'design-system'): Promise<TestEngineResult> {
        // Step 5: Capture DOM
        this.emitProgress(5, 10, 'Capturando estilos del DOM...');
        await this.captureService!.captureDesignSystemStyles();
        await this.captureService!.captureHTML();

        const designDataPath = path.join(Config.paths.assets, Config.files.designSystem);
        const webStylesPath = path.join(Config.paths.output, Config.files.webStyles);
        const webStylesData = JSON.parse(fs.readFileSync(webStylesPath, 'utf-8'));

        // Step 6: Figma comparison (if applicable)
        let figmaFindings: Finding[] = [];
        if (mode === 'figma') {
            this.emitProgress(6, 10, 'Comparando contra especificaciones Figma...');
            const figmaCSSPath = path.join(Config.paths.assets, Config.files.figmaCSS);
            const figmaBlocks = parseFigmaCSS(figmaCSSPath);
            const matcher = new FigmaMatcher();
            figmaFindings = matcher.match(figmaBlocks, webStylesData);
        } else {
            this.emitProgress(6, 10, 'Modo design-system, omitiendo Figma...');
        }

        // Step 7: Token validation
        this.emitProgress(7, 10, 'Validando tokens del Design System...');
        const validator = new TokenValidator(designDataPath);
        const dsFindings: Finding[] = validator.validate(webStylesData);
        dsFindings.forEach(f => f.source = 'design-system');

        // Cross-reference: Figma PASS overrides DS FAIL
        if (figmaFindings.length > 0) {
            const figmaValidated = new Set<string>();
            for (const f of figmaFindings) {
                if (f.status === 'PASS') figmaValidated.add(`${f.property}::${f.actual}`);
            }
            for (const f of dsFindings) {
                if (f.status === 'FAIL' && figmaValidated.has(`${f.property}::${f.actual}`)) {
                    f.status = 'PASS';
                    f.comment = `Validado por diseño Figma. ${f.comment || ''}`;
                }
            }
        }

        const allFindings = [...figmaFindings, ...dsFindings];

        // Step 8: AI recommendations
        this.emitProgress(8, 10, 'Generando recomendaciones con IA...');
        const analyzer = this.createAnalyzer();
        const tokenReference = validator.getTokenReference();
        const recommendations = await analyzer.generateRecommendations(allFindings, webScreenshotPath, tokenReference);

        const auditResult: AuditResult = { findings: allFindings, recommendations };

        // Step 9: PDF
        this.emitProgress(9, 10, 'Generando reporte PDF...');
        const pdfName = `audit-design-report-${Config.engine}-${Date.now()}.pdf`;
        const pdfPath = path.join(Config.paths.reports, pdfName);

        if (auditResult.findings.length > 0) {
            await generatePDFReport(auditResult, pdfPath, mode);
        }

        return { mode, pdfPath, pdfName, auditResult };
    }

    private createAnalyzer(): Analyzer {
        const engine = this.runtimeConfig.engine;
        if (engine === 'gemini') {
            return new GeminiAnalyzer(Config.geminiApiKey);
        }
        return new OpenAIAnalyzer(Config.openaiApiKey);
    }

    private async cleanup() {
        if (this.browserService) {
            await this.browserService.close();
            this.browserService = null;
        }
    }
}
