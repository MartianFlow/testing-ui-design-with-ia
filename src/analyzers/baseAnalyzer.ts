import { AuditResult, Finding, Recommendation, VisualDifference } from '../types/index.js';

export interface VisualAnalysisResult {
    differences: VisualDifference[];
    recommendations: Recommendation[];
}

export interface Analyzer {
    analyze(
        designDataPath: string,
        webStylesPath: string,
        figmaImagePath: string,
        webScreenshotPath: string,
        mode: 'figma' | 'design-system',
        webHTMLPath?: string
    ): Promise<AuditResult>;

    generateRecommendations(
        findings: Finding[],
        webScreenshotPath: string,
        tokenReference?: string
    ): Promise<Recommendation[]>;

    analyzeVisualDiff(
        figmaImagePath: string,
        webScreenshotPath: string,
        diffImagePath: string,
        prompt: string
    ): Promise<VisualAnalysisResult>;
}
