import { GoogleGenerativeAI } from '@google/generative-ai';
import * as fs from 'fs';
import { Finding, Recommendation, AuditResult, VisualDifference } from '../types/index.js';
import { Analyzer, VisualAnalysisResult } from './baseAnalyzer.js';
import { PromptUtils } from '../utils/promptUtils.js';
import { Logger } from '../utils/logger.js';

export class GeminiAnalyzer implements Analyzer {
    private genAI: GoogleGenerativeAI;

    constructor(apiKey: string) {
        this.genAI = new GoogleGenerativeAI(apiKey);
    }

    private fileToGenerativePart(path: string, mimeType: string) {
        return {
            inlineData: {
                data: Buffer.from(fs.readFileSync(path)).toString('base64'),
                mimeType,
            },
        };
    }

    async analyze(
        designDataPath: string,
        webStylesPath: string,
        figmaImagePath: string,
        webScreenshotPath: string,
        mode: 'figma' | 'design-system',
        webHTMLPath?: string
    ): Promise<AuditResult> {
        const designData = fs.readFileSync(designDataPath, 'utf-8');
        const webStyles = fs.readFileSync(webStylesPath, 'utf-8');

        const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

        const systemPrompt = PromptUtils.getSystemPrompt(mode);
        const outputRules = PromptUtils.getOutputRules();
        const fullPrompt = `${systemPrompt}\n${outputRules}`;

        try {
            Logger.ai('gemini', `Iniciando análisis multimodal en modo: ${mode}...`);

            const webImagePart = this.fileToGenerativePart(webScreenshotPath, 'image/png');
            let promptParts: any[] = [
                fullPrompt,
                `DATOS DE REFERENCIA (${mode.toUpperCase()}): \n${designData}`,
                `DATOS ACTUALES WEB (ESTILOS EXTRAÍDOS): \n${webStyles}`,
                webImagePart
            ];

            if (mode === 'design-system' && webHTMLPath && fs.existsSync(webHTMLPath)) {
                const webHTML = fs.readFileSync(webHTMLPath, 'utf-8');
                promptParts.push(`ESTRUCTURA HTML DE LA PÁGINA (CON SHADOW DOM):\n${webHTML}`);
            }

            if (mode === 'figma' && fs.existsSync(figmaImagePath)) {
                promptParts.push(this.fileToGenerativePart(figmaImagePath, 'image/png'));
            }

            const result = await model.generateContent(promptParts);

            const responseText = result.response.text();
            const markDownToJson = responseText.replace(/```json\n?|\n?```/g, '').trim();
            Logger.ai('gemini', 'Análisis completado exitosamente.');

            const parsed = JSON.parse(markDownToJson);

            let findings: Finding[] = [];
            if (Array.isArray(parsed)) {
                findings = parsed;
            } else if (parsed.findings && Array.isArray(parsed.findings)) {
                findings = parsed.findings;
            } else {
                const firstKey = Object.keys(parsed)[0];
                if (firstKey && Array.isArray(parsed[firstKey])) {
                    findings = parsed[firstKey];
                }
            }

            const recommendations = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
            return { findings, recommendations };
        } catch (error: any) {
            Logger.error('Error en el análisis de Gemini', error);
            return { findings: [], recommendations: [] };
        }
    }

    async generateRecommendations(findings: Finding[], webScreenshotPath: string, tokenReference?: string): Promise<Recommendation[]> {
        try {
            Logger.ai('gemini', 'Generando recomendaciones con Gemini basadas en auditoría programática...');

            const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

            const total = findings.length;
            const pass = findings.filter(f => f.status === 'PASS').length;
            const fail = findings.filter(f => f.status === 'FAIL').length;
            const pct = total > 0 ? ((pass / total) * 100).toFixed(1) : '0.0';

            const summary = `### RESUMEN DE AUDITORÍA:\n- Total propiedades evaluadas: ${total}\n- PASS: ${pass} (${pct}%)\n- FAIL: ${fail} (${(100 - parseFloat(pct)).toFixed(1)}%)`;

            const failFindings = findings.filter(f => f.status === 'FAIL');
            const byProp: Record<string, Finding[]> = {};
            for (const f of failFindings) {
                if (!byProp[f.property]) byProp[f.property] = [];
                byProp[f.property].push(f);
            }

            const failDetails = Object.entries(byProp).map(([prop, items]) => {
                const examples = items.slice(0, 8).map(f =>
                    `  - ${f.elementName}: actual="${f.actual}" → esperado="${f.expected}" | ${f.comment}`
                ).join('\n');
                const more = items.length > 8 ? `\n  ... y ${items.length - 8} elementos más` : '';
                return `### ${prop.toUpperCase()} (${items.length} fallos):\n${examples}${more}`;
            }).join('\n\n');

            const prompt = PromptUtils.getRecommendationPrompt(summary, failDetails, tokenReference || '');
            Logger.ai('gemini', `Prompt de recomendaciones: ${prompt.length} chars`);
            const webImagePart = this.fileToGenerativePart(webScreenshotPath, 'image/png');

            const result = await model.generateContent([prompt, webImagePart]);

            const responseText = result.response.text();
            Logger.ai('gemini', `Respuesta recibida (${responseText.length} chars).`);
            const markDownToJson = responseText.replace(/```json\n?|\n?```/g, '').trim();
            const parsed = JSON.parse(markDownToJson);

            const recs = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
            Logger.ai('gemini', `Recomendaciones parseadas: ${recs.length}`);
            if (recs.length === 0) {
                Logger.warn(`Respuesta sin recommendations. Keys encontradas: ${Object.keys(parsed).join(', ')}`);
            }
            return recs;
        } catch (error: any) {
            Logger.error('Error generando recomendaciones con Gemini', error);
            return [];
        }
    }

    async analyzeVisualDiff(figmaImagePath: string, webScreenshotPath: string, diffImagePath: string, prompt: string): Promise<VisualAnalysisResult> {
        try {
            Logger.ai('gemini', 'Analizando diferencias visuales con Gemini Vision...');

            const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

            const figmaImagePart = this.fileToGenerativePart(figmaImagePath, 'image/png');
            const webImagePart = this.fileToGenerativePart(webScreenshotPath, 'image/png');
            const diffImagePart = this.fileToGenerativePart(diffImagePath, 'image/png');

            const result = await model.generateContent([
                prompt,
                'Imagen 1 - FIGMA (Referencia):',
                figmaImagePart,
                'Imagen 2 - WEB (Implementacion actual):',
                webImagePart,
                'Imagen 3 - MAPA DE DIFERENCIAS (rojo = pixeles diferentes):',
                diffImagePart,
            ]);

            const responseText = result.response.text();
            Logger.ai('gemini', `Respuesta visual recibida (${responseText.length} chars).`);
            const markDownToJson = responseText.replace(/```json\n?|\n?```/g, '').trim();
            const parsed = JSON.parse(markDownToJson);

            const differences: VisualDifference[] = Array.isArray(parsed.differences) ? parsed.differences : [];
            const recommendations: Recommendation[] = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];

            Logger.ai('gemini', `Diferencias visuales: ${differences.length}, Recomendaciones: ${recommendations.length}`);
            return { differences, recommendations };
        } catch (error: any) {
            Logger.error('Error en analisis visual de Gemini', error);
            return { differences: [], recommendations: [] };
        }
    }
}
