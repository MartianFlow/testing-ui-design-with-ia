export interface Finding {
    elementName: string;
    property: string;
    expected: string;
    actual: string;
    status: 'FAIL' | 'PASS';
    comment?: string;
    source?: 'figma' | 'design-system';
}

export interface Recommendation {
    category: string;
    title: string;
    description: string;
    priority: 'alta' | 'media' | 'baja';
}

export interface AuditResult {
    findings: Finding[];
    recommendations: Recommendation[];
}

export interface VisualDiffRegion {
    name: string;
    mismatchCount: number;
    totalPixels: number;
    mismatchPercentage: number;
}

export interface VisualDifference {
    category: 'color' | 'typography' | 'spacing' | 'layout' | 'missing-element' | 'extra-element' | 'size' | 'alignment';
    element: string;
    description: string;
    severity: 'critical' | 'major' | 'minor';
    location: string;
}

export interface VisualDiffResult {
    diffImagePath: string;
    sideByImagePath: string;
    overlayImagePath: string;
    figmaImagePath: string;
    webScreenshotPath: string;
    totalPixels: number;
    mismatchCount: number;
    matchPercentage: number;
    mismatchPercentage: number;
    regions: VisualDiffRegion[];
    aiDifferences: VisualDifference[];
    recommendations: Recommendation[];
    dimensions: { width: number; height: number };
}

export interface FigmaBlock {
    name: string;
    typographyStyle?: string;
    figmaFont?: string;
    figmaFontStyle?: string;
    figmaFontSize?: string;
    figmaLineHeight?: string;
    semanticTokens: string[];
    styles: Record<string, string>;
}

// === Web Dashboard Types ===

export interface RuntimeConfig {
    engine: 'openai' | 'gemini';
    comparisonMode: 'figma' | 'design-system' | 'visual';
    targetUrl?: string;
    headless: boolean;
    openaiApiKey?: string;
    geminiApiKey?: string;
}

export type AuditState = 'idle' | 'running' | 'waiting-navigation' | 'completed' | 'error';

export interface TestProgress {
    step: number;
    totalSteps: number;
    label: string;
    state: AuditState;
}

export interface TestEngineResult {
    mode: 'figma' | 'design-system' | 'visual';
    pdfPath: string;
    pdfName: string;
    auditResult?: AuditResult;
    visualResult?: VisualDiffResult;
}
