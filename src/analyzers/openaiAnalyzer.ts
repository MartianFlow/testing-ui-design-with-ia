import OpenAI from 'openai';
import * as fs from 'fs';
import { Finding, Recommendation, AuditResult, VisualDifference } from '../types/index.js';
import { Analyzer, VisualAnalysisResult } from './baseAnalyzer.js';
import { Logger } from '../utils/logger.js';
import { PromptUtils } from '../utils/promptUtils.js';

export class OpenAIAnalyzer implements Analyzer {
    private openai: OpenAI;

    constructor(apiKey: string) {
        this.openai = new OpenAI({ apiKey });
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

        const webScreenshotBase64 = Buffer.from(fs.readFileSync(webScreenshotPath)).toString('base64');

        const systemPrompt = PromptUtils.getSystemPrompt(mode);
        const outputRules = PromptUtils.getOutputRules();
        const fullPrompt = `${systemPrompt}\n${outputRules}`;

        try {
            Logger.ai('openai', `Iniciando análisis multimodal (${mode.toUpperCase()}) con GPT-4o...`);

            const messageContent: any[] = [
                { type: "text", text: fullPrompt },
                { type: "text", text: `DATOS DE REFERENCIA (${mode.toUpperCase()}):\n${designData}` },
                { type: "text", text: `DATOS ACTUALES WEB (ESTILOS EXTRAÍDOS):\n${webStyles}` },
                {
                    type: "image_url",
                    image_url: { url: `data:image/png;base64,${webScreenshotBase64}` },
                },
            ];

            if (mode === 'design-system' && webHTMLPath && fs.existsSync(webHTMLPath)) {
                const webHTML = fs.readFileSync(webHTMLPath, 'utf-8');
                messageContent.push({
                    type: "text",
                    text: `ESTRUCTURA HTML DE LA PÁGINA (CON SHADOW DOM):\n${webHTML}`,
                });
            }

            if (mode === 'figma' && fs.existsSync(figmaImagePath)) {
                const figmaImageBase64 = Buffer.from(fs.readFileSync(figmaImagePath)).toString('base64');
                messageContent.push({
                    type: "image_url",
                    image_url: { url: `data:image/png;base64,${figmaImageBase64}` },
                });
            }

            const response = await this.openai.chat.completions.create({
                model: "gpt-4o",
                messages: [{ role: "user", content: messageContent }],
                response_format: { type: "json_object" },
                max_tokens: 16384
            });

            const responseText = response.choices[0].message.content || '{}';
            const parsed = JSON.parse(responseText);

            Logger.ai('openai', 'Análisis completado exitosamente.');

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
            Logger.error('Error en el análisis de OpenAI', error);
            return { findings: [], recommendations: [] };
        }
    }

    async generateRecommendations(findings: Finding[], webScreenshotPath: string, tokenReference?: string): Promise<Recommendation[]> {
        try {
            Logger.ai('openai', 'Generando recomendaciones con GPT-4o basadas en auditoría programática...');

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
            Logger.ai('openai', `Prompt de recomendaciones: ${prompt.length} chars`);

            const webScreenshotBase64 = Buffer.from(fs.readFileSync(webScreenshotPath)).toString('base64');

            const response = await this.openai.chat.completions.create({
                model: "gpt-4o",
                messages: [
                    {
                        role: "system",
                        content: "Eres un consultor experto en Design Systems. Respondes siempre en JSON válido con la estructura solicitada. Generas recomendaciones detalladas usando tokens CSS con variables --sp-*."
                    },
                    {
                        role: "user",
                        content: [
                            { type: "text", text: prompt },
                            { type: "image_url", image_url: { url: `data:image/png;base64,${webScreenshotBase64}` } }
                        ]
                    }
                ],
                response_format: { type: "json_object" },
                max_tokens: 8192
            });

            const responseText = response.choices[0].message.content || '{}';
            Logger.ai('openai', `Respuesta recibida (${responseText.length} chars). Finish reason: ${response.choices[0].finish_reason}`);
            const markDownToJson = responseText.replace(/```json\n?|\n?```/g, '').trim();
            const parsed = JSON.parse(markDownToJson);

            const recs = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
            Logger.ai('openai', `Recomendaciones parseadas: ${recs.length}`);
            if (recs.length === 0) {
                Logger.warn(`Respuesta sin recommendations. Keys encontradas: ${Object.keys(parsed).join(', ')}`);
            }
            return recs;
        } catch (error: any) {
            Logger.error('Error generando recomendaciones con OpenAI', error);
            if (error?.response?.data) {
                Logger.error('Detalle API:', error.response.data);
            }
            return [];
        }
    }

    async analyzeVisualDiff(figmaImagePath: string, webScreenshotPath: string, diffImagePath: string, prompt: string): Promise<VisualAnalysisResult> {
        try {
            Logger.ai('openai', 'Analizando diferencias visuales con GPT-4o Vision...');

            const figmaBase64 = Buffer.from(fs.readFileSync(figmaImagePath)).toString('base64');
            const webBase64 = Buffer.from(fs.readFileSync(webScreenshotPath)).toString('base64');
            const diffBase64 = Buffer.from(fs.readFileSync(diffImagePath)).toString('base64');

            const response = await this.openai.chat.completions.create({
                model: "gpt-4o",
                messages: [
                    {
                        role: "user",
                        content: [
                            { type: "text", text: prompt },
                            { type: "text", text: "Imagen 1 - FIGMA (Referencia):" },
                            { type: "image_url", image_url: { url: `data:image/png;base64,${figmaBase64}` } },
                            { type: "text", text: "Imagen 2 - WEB (Implementacion actual):" },
                            { type: "image_url", image_url: { url: `data:image/png;base64,${webBase64}` } },
                            { type: "text", text: "Imagen 3 - MAPA DE DIFERENCIAS (rojo = pixeles diferentes):" },
                            { type: "image_url", image_url: { url: `data:image/png;base64,${diffBase64}` } },
                        ]
                    }
                ],
                response_format: { type: "json_object" },
                max_tokens: 8192
            });

            const responseText = response.choices[0].message.content || '{}';
            Logger.ai('openai', `Respuesta visual recibida (${responseText.length} chars). Finish reason: ${response.choices[0].finish_reason}`);
            const markDownToJson = responseText.replace(/```json\n?|\n?```/g, '').trim();
            const parsed = JSON.parse(markDownToJson);

            const differences: VisualDifference[] = Array.isArray(parsed.differences) ? parsed.differences : [];
            const recommendations: Recommendation[] = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];

            Logger.ai('openai', `Diferencias visuales: ${differences.length}, Recomendaciones: ${recommendations.length}`);
            return { differences, recommendations };
        } catch (error: any) {
            Logger.error('Error en analisis visual de OpenAI', error);
            if (error?.response?.data) {
                Logger.error('Detalle API:', error.response.data);
            }
            return { differences: [], recommendations: [] };
        }
    }
}
