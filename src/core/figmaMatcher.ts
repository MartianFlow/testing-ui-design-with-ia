import { FigmaBlock, Finding } from '../types/index.js';
import { Logger } from '../utils/logger.js';

// SP component name → DOM class prefix mapping
const SP_COMPONENT_MAP: Record<string, string> = {
    'Breadcrumbs': 'sp-ml-breadcrumbs',
    'Dropdown': 'sp-at-dropdown',
    'Autocomplete': 'sp-at-input',
    'Chips': 'sp-at-chip',
    'Tablas': 'sp-ml-dynamic-table',
    'Tags': 'sp-at-tag',
    'Paginador': 'sp-at-paginator',
    'Acción': 'sp-at-btn',
};

const FONT_VARIANT_WEIGHT: Record<string, string> = {
    'thin': '100', 'light': '300', 'regular': '400',
    'medium': '500', 'semibold': '600', 'bold': '700',
    'extrabold': '800', 'black': '900',
};

interface MatchResult {
    domElement: any;
    domIndex: number;
    score: number;
    matchType: string;
}

export class FigmaMatcher {

    match(figmaBlocks: FigmaBlock[], domElements: any[]): Finding[] {
        const findings: Finding[] = [];
        const usedDomIndices = new Set<number>();
        let matchedCount = 0;

        // Pre-build index of blocks by name for merging related blocks
        const blocksByName = new Map<string, FigmaBlock[]>();
        for (const b of figmaBlocks) {
            const key = b.name.toLowerCase().trim();
            if (!blocksByName.has(key)) blocksByName.set(key, []);
            blocksByName.get(key)!.push(b);
        }

        for (const block of figmaBlocks) {
            const result = this.findBestMatch(block, domElements, usedDomIndices);

            if (result) {
                usedDomIndices.add(result.domIndex);
                matchedCount++;
                const merged = this.mergeRelatedBlocks(block, blocksByName);
                const blockFindings = this.compareProperties(merged, result.domElement, result.matchType);
                findings.push(...blockFindings);
            }
        }

        Logger.info(`FigmaMatcher: ${matchedCount} bloques matcheados de ${figmaBlocks.length} totales`);

        return findings;
    }

    /**
     * Merge Figma blocks with the same name (case-insensitive).
     * Figma exports container + text as separate blocks with the same name.
     * Only merges when there are exactly 2 blocks (container + text pair).
     */
    private mergeRelatedBlocks(block: FigmaBlock, blocksByName: Map<string, FigmaBlock[]>): FigmaBlock {
        const key = block.name.toLowerCase().trim();
        const siblings = blocksByName.get(key);
        if (!siblings || siblings.length !== 2) return block;

        const other = siblings.find(b => b !== block);
        if (!other) return block;

        const merged: FigmaBlock = {
            name: block.name,
            styles: { ...block.styles },
            semanticTokens: [...block.semanticTokens],
            typographyStyle: block.typographyStyle,
            figmaFont: block.figmaFont,
            figmaFontStyle: block.figmaFontStyle,
            figmaFontSize: block.figmaFontSize,
            figmaLineHeight: block.figmaLineHeight,
        };

        // Add missing properties from sibling (don't override existing)
        for (const [prop, value] of Object.entries(other.styles)) {
            if (!merged.styles[prop]) {
                merged.styles[prop] = value;
            }
        }
        if (!merged.figmaFont && other.figmaFont) merged.figmaFont = other.figmaFont;
        if (!merged.figmaFontStyle && other.figmaFontStyle) merged.figmaFontStyle = other.figmaFontStyle;
        if (!merged.figmaFontSize && other.figmaFontSize) merged.figmaFontSize = other.figmaFontSize;
        if (!merged.figmaLineHeight && other.figmaLineHeight) merged.figmaLineHeight = other.figmaLineHeight;
        if (!merged.typographyStyle && other.typographyStyle) merged.typographyStyle = other.typographyStyle;
        for (const token of other.semanticTokens) {
            if (!merged.semanticTokens.includes(token)) merged.semanticTokens.push(token);
        }

        return merged;
    }

    private findBestMatch(block: FigmaBlock, domElements: any[], used: Set<number>): MatchResult | null {
        let best: MatchResult | null = null;

        for (let i = 0; i < domElements.length; i++) {
            if (used.has(i)) continue;

            const el = domElements[i];
            const result = this.calculateMatchScore(block, el, i);

            if (result && (!best || result.score > best.score)) {
                best = result;
            }
        }

        // Minimum score threshold to consider a match valid
        return best && best.score >= 3 ? best : null;
    }

    private calculateMatchScore(block: FigmaBlock, domEl: any, index: number): MatchResult | null {
        let score = 0;
        let matchType = '';
        const blockName = block.name.toLowerCase().trim();
        const domText = (domEl.text || '').toLowerCase().trim();
        const domClass = (domEl.class || '').toLowerCase();
        const domTag = (domEl.tag || '').toLowerCase();

        // 1. Exact text match (highest confidence)
        if (domText && blockName && domText.length > 2) {
            if (domText === blockName) {
                score += 10;
                matchType = 'texto-exacto';
            } else if (blockName.includes(domText) || domText.includes(blockName)) {
                score += 7;
                matchType = 'texto-parcial';
            }
        }

        // 2. SP Component class match
        if (score === 0) {
            const spMatch = this.matchSPComponent(block.name, domClass);
            if (spMatch) {
                score += 6;
                matchType = `componente-${spMatch}`;
            }
        }

        // 3. Tag name match (e.g., Figma "Label" → DOM <label>)
        if (score === 0 && domTag && blockName === domTag) {
            score += 2;
            matchType = 'tag-nombre';
        }

        // 4. Property-based matching (font + size + color + width combo)
        if (score < 5) {
            const propScore = this.propertyMatchScore(block, domEl);
            if (propScore >= 2) {
                score += propScore;
                if (!matchType) matchType = 'propiedades';
                else matchType += '+propiedades';
            }
        }

        return score > 0 ? { domElement: domEl, domIndex: index, score, matchType } : null;
    }

    private matchSPComponent(blockName: string, domClass: string): string | null {
        // Check if block name contains SP component identifier
        for (const [spName, classPrefix] of Object.entries(SP_COMPONENT_MAP)) {
            if (blockName.includes(spName) && domClass.includes(classPrefix)) {
                return spName;
            }
        }
        return null;
    }

    private propertyMatchScore(block: FigmaBlock, domEl: any): number {
        let score = 0;
        const fs = this.normalizeFigmaStyles(block);
        const ds = domEl.styles || {};

        if (fs.fontSize && ds.size && fs.fontSize === ds.size) score += 1.5;
        if (fs.color && ds.color && fs.color === ds.color.toUpperCase()) score += 1.5;
        if (fs.fontFamily && ds.font) {
            const figmaBase = fs.fontFamily.toLowerCase();
            const domBase = ds.font.toLowerCase();
            if (figmaBase.includes('roboto') && domBase.includes('roboto')) score += 1;
            else if (figmaBase.includes('kiffo') && domBase.includes('kiffo')) score += 1;
        }
        // Width match helps disambiguate elements with same tag/properties
        if (fs.width && ds.width && fs.width === ds.width && fs.width !== '0px') score += 1.5;

        return score;
    }

    private normalizeFigmaStyles(block: FigmaBlock): Record<string, string> {
        const s = block.styles;
        return {
            fontFamily: (s.fontFamily || '').replace(/'/g, '').trim(),
            fontSize: s.fontSize || block.figmaFontSize || '',
            fontWeight: s.fontWeight || '',
            color: (s.color || '').toUpperCase(),
            background: (s.background || '').toUpperCase(),
            padding: s.padding || '',
            margin: s.margin || '',
            gap: s.gap || '',
            border: s.border || '',
            borderRadius: s.borderRadius || '',
            width: s.width || '',
        };
    }

    private getEffectiveWeight(domFont: string): string | null {
        const lower = (domFont || '').toLowerCase();
        for (const [variant, weight] of Object.entries(FONT_VARIANT_WEIGHT)) {
            if (lower.includes(variant)) return weight;
        }
        return null;
    }

    /**
     * Compare ALL DOM properties against Figma specs.
     * Driven from the DOM side: every relevant DOM property generates a finding.
     * If Figma specifies the property → compare (PASS/FAIL).
     * If Figma doesn't specify → show DOM value as PASS (sin spec).
     */
    private compareProperties(block: FigmaBlock, domEl: any, matchType: string): Finding[] {
        const findings: Finding[] = [];
        const figma = this.normalizeFigmaStyles(block);
        const dom = domEl.styles || {};
        const domText = (domEl.text || '').substring(0, 30);
        const domClass = ((domEl.class || '').split(' ')[0]) || domEl.tag;
        const elementName = domText ? `${domClass} '${domText}'` : domClass;
        const matchNote = `[Match: ${matchType}]`;

        // Font family
        const domFont = dom.font || '';
        if (figma.fontFamily && domFont) {
            const figmaBase = figma.fontFamily.toLowerCase();
            const domFontLower = domFont.toLowerCase();
            const familyMatch =
                (figmaBase.includes('roboto') && domFontLower.includes('roboto')) ||
                (figmaBase.includes('kiffo') && domFontLower.includes('kiffo'));

            findings.push({
                elementName, property: 'font', source: 'figma',
                expected: `${figma.fontFamily} (Figma)`,
                actual: domFont,
                status: familyMatch ? 'PASS' : 'FAIL',
                comment: familyMatch
                    ? `Familia coincide. ${matchNote}`
                    : `Figma: ${figma.fontFamily}, DOM: ${domFont}. ${matchNote}`,
            });
        } else if (domFont) {
            findings.push({
                elementName, property: 'font', source: 'figma',
                expected: 'Sin spec Figma',
                actual: domFont,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        // Font size
        const domSize = dom.size || '';
        if (figma.fontSize && domSize) {
            const match = figma.fontSize === domSize;
            findings.push({
                elementName, property: 'size', source: 'figma',
                expected: `${figma.fontSize} (Figma)`,
                actual: domSize,
                status: match ? 'PASS' : 'FAIL',
                comment: match ? `Tamaño coincide. ${matchNote}` : `Figma: ${figma.fontSize}, DOM: ${domSize}. ${matchNote}`,
            });
        } else if (domSize) {
            findings.push({
                elementName, property: 'size', source: 'figma',
                expected: 'Sin spec Figma',
                actual: domSize,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        // Font weight
        const domDeclaredWeight = dom.weight || '';
        if (figma.fontWeight && domDeclaredWeight) {
            const domEffectiveWeight = this.getEffectiveWeight(domFont) || domDeclaredWeight;
            const match = figma.fontWeight === domEffectiveWeight || figma.fontWeight === domDeclaredWeight;

            findings.push({
                elementName, property: 'weight', source: 'figma',
                expected: `${figma.fontWeight} (Figma: ${block.figmaFontStyle || 'N/A'})`,
                actual: `${domDeclaredWeight} (efectivo: ${domEffectiveWeight}, font: ${domFont})`,
                status: match ? 'PASS' : 'FAIL',
                comment: match
                    ? `Peso coincide (${block.figmaFontStyle || ''}=${figma.fontWeight}). ${matchNote}`
                    : `Figma: ${figma.fontWeight} (${block.figmaFontStyle || ''}), DOM efectivo: ${domEffectiveWeight}. ${matchNote}`,
            });
        } else if (domDeclaredWeight) {
            findings.push({
                elementName, property: 'weight', source: 'figma',
                expected: 'Sin spec Figma',
                actual: `${domDeclaredWeight} (font: ${domFont})`,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        // Color
        const domColor = (dom.color || '').toUpperCase();
        if (figma.color && figma.color !== 'TRANSPARENT' && domColor) {
            const match = figma.color === domColor;
            const tokenNote = block.semanticTokens.length > 0
                ? ` Token: ${block.semanticTokens.join(', ')}`
                : '';
            findings.push({
                elementName, property: 'color', source: 'figma',
                expected: `${figma.color} (Figma)${tokenNote}`,
                actual: dom.color || 'N/A',
                status: match ? 'PASS' : 'FAIL',
                comment: match ? `Color coincide. ${matchNote}` : `Figma: ${figma.color}, DOM: ${dom.color}. ${matchNote}`,
            });
        } else if (domColor && domColor !== 'TRANSPARENT') {
            findings.push({
                elementName, property: 'color', source: 'figma',
                expected: 'Sin spec Figma',
                actual: dom.color,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        // Background
        const domBg = (dom.bg || '').toUpperCase();
        if (figma.background && figma.background !== 'TRANSPARENT' && figma.background !== '#FFFFFF') {
            const match = figma.background === domBg;
            findings.push({
                elementName, property: 'bg', source: 'figma',
                expected: `${figma.background} (Figma)`,
                actual: dom.bg || 'N/A',
                status: match ? 'PASS' : 'FAIL',
                comment: match ? `Fondo coincide. ${matchNote}` : `Figma: ${figma.background}, DOM: ${dom.bg}. ${matchNote}`,
            });
        } else if (domBg && domBg !== 'TRANSPARENT' && domBg !== '#FFFFFF') {
            findings.push({
                elementName, property: 'bg', source: 'figma',
                expected: 'Sin spec Figma',
                actual: dom.bg,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        // Padding
        const domPadding = dom.padding || '0px';
        if (figma.padding && figma.padding !== '0px') {
            const match = this.normalizeSpacing(figma.padding) === this.normalizeSpacing(domPadding);
            findings.push({
                elementName, property: 'padding', source: 'figma',
                expected: `${figma.padding} (Figma)`,
                actual: domPadding,
                status: match ? 'PASS' : 'FAIL',
                comment: match ? `Padding coincide. ${matchNote}` : `Figma: ${figma.padding}, DOM: ${domPadding}. ${matchNote}`,
            });
        } else if (domPadding !== '0px') {
            findings.push({
                elementName, property: 'padding', source: 'figma',
                expected: 'Sin spec Figma',
                actual: domPadding,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        // Border radius
        const domRadius = dom.radius || '0px';
        if (figma.borderRadius && figma.borderRadius !== '0px') {
            const match = figma.borderRadius === domRadius;
            findings.push({
                elementName, property: 'radius', source: 'figma',
                expected: `${figma.borderRadius} (Figma)`,
                actual: domRadius,
                status: match ? 'PASS' : 'FAIL',
                comment: match ? `Radius coincide. ${matchNote}` : `Figma: ${figma.borderRadius}, DOM: ${domRadius}. ${matchNote}`,
            });
        } else if (domRadius !== '0px') {
            findings.push({
                elementName, property: 'radius', source: 'figma',
                expected: 'Sin spec Figma',
                actual: domRadius,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        // Border
        const domBorder = dom.border || '';
        const domBorderIsNone = !domBorder || domBorder.includes('none') || domBorder.startsWith('0px');
        if (figma.border && !figma.border.includes('none') && figma.border !== '0px') {
            const match = this.normalizeBorder(figma.border) === this.normalizeBorder(domBorder);
            findings.push({
                elementName, property: 'border', source: 'figma',
                expected: `${figma.border} (Figma)`,
                actual: domBorder,
                status: match ? 'PASS' : 'FAIL',
                comment: match ? `Borde coincide. ${matchNote}` : `Figma: ${figma.border}, DOM: ${domBorder}. ${matchNote}`,
            });
        } else if (!domBorderIsNone) {
            findings.push({
                elementName, property: 'border', source: 'figma',
                expected: 'Sin spec Figma',
                actual: domBorder,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        // Gap
        const domGap = dom.gap || '0px';
        if (figma.gap && figma.gap !== '0px' && figma.gap !== 'normal') {
            const match = figma.gap === domGap;
            findings.push({
                elementName, property: 'gap', source: 'figma',
                expected: `${figma.gap} (Figma)`,
                actual: domGap,
                status: match ? 'PASS' : 'FAIL',
                comment: match ? `Gap coincide. ${matchNote}` : `Figma: ${figma.gap}, DOM: ${domGap}. ${matchNote}`,
            });
        } else if (domGap !== '0px' && domGap !== 'normal') {
            findings.push({
                elementName, property: 'gap', source: 'figma',
                expected: 'Sin spec Figma',
                actual: domGap,
                status: 'PASS',
                comment: `Solo DOM. ${matchNote}`,
            });
        }

        return findings;
    }

    private normalizeSpacing(value: string): string {
        return value.split(/\s+/).map(v => v.trim()).filter(Boolean).join(' ');
    }

    private normalizeBorder(value: string): string {
        const parts = value.split(/\s+/);
        if (parts.length >= 3) {
            return `${parts[0]} ${parts[1]} ${parts[2].toUpperCase()}`;
        }
        return value.toUpperCase();
    }
}
