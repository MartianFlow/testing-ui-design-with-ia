import * as fs from 'fs';
import { FigmaBlock } from '../types/index.js';
import { Logger } from '../utils/logger.js';

const NOISE_NAMES = new Set([
    'Auto layout', 'Inside auto layout',
]);
const NOISE_PATTERNS = [
    /^Frame \d+/,
    /^identical to box height/,
    /^or \d+%/,
];
const FONT_STYLE_TO_WEIGHT: Record<string, string> = {
    'thin': '100', 'light': '300', 'regular': '400',
    'medium': '500', 'semibold': '600', 'bold': '700',
    'extrabold': '800', 'black': '900',
};

function isNoise(name: string): boolean {
    if (NOISE_NAMES.has(name)) return true;
    return NOISE_PATTERNS.some(p => p.test(name));
}

function isTypographyMeta(comment: string): boolean {
    return /Font:\s*\w+/i.test(comment);
}

function isSemanticToken(comment: string): boolean {
    const trimmed = comment.trim();
    if (trimmed.includes('\n')) return false;
    const tokenPrefixes = ['Azules/', 'Grises/', 'Brand/', 'Extendidos/', 'Semánticos/'];
    return tokenPrefixes.some(p => trimmed.startsWith(p));
}

function toCamelCase(str: string): string {
    return str.replace(/-([a-z])/g, (g) => g[1].toUpperCase());
}

function parseCSSBlock(cssText: string): Record<string, string> {
    const styles: Record<string, string> = {};
    for (const line of cssText.split('\n')) {
        const trimmed = line.trim();
        if (trimmed && trimmed.includes(':') && !trimmed.startsWith('//')) {
            const colonIdx = trimmed.indexOf(':');
            const prop = trimmed.substring(0, colonIdx).trim();
            const value = trimmed.substring(colonIdx + 1).trim().replace(/;$/, '');
            if (prop && value && !prop.includes(' ')) {
                styles[toCamelCase(prop)] = value;
            }
        }
    }
    return styles;
}

export function parseFigmaCSS(cssFilePath: string, outputJsonPath?: string): FigmaBlock[] {
    const raw = fs.readFileSync(cssFilePath, 'utf-8');

    // Tokenize: split into alternating CSS content and comments
    const commentRegex = /\/\*([\s\S]*?)\*\//g;
    const tokens: { type: 'comment' | 'css'; content: string }[] = [];

    let lastIndex = 0;
    let match;
    while ((match = commentRegex.exec(raw)) !== null) {
        if (match.index > lastIndex) {
            const css = raw.substring(lastIndex, match.index).trim();
            if (css) tokens.push({ type: 'css', content: css });
        }
        tokens.push({ type: 'comment', content: match[1].trim() });
        lastIndex = match.index + match[0].length;
    }
    const remaining = raw.substring(lastIndex).trim();
    if (remaining) tokens.push({ type: 'css', content: remaining });

    // Process tokens into blocks
    const blocks: FigmaBlock[] = [];
    let current: FigmaBlock | null = null;

    for (const token of tokens) {
        if (token.type === 'comment') {
            const content = token.content;

            // Typography metadata comment (multi-line with Font: keyword)
            if (isTypographyMeta(content)) {
                if (current) {
                    const firstLine = content.split('\n')[0].trim();
                    current.typographyStyle = firstLine;
                    const fontMatch = content.match(/Font:\s*(\w+)/i);
                    const styleMatch = content.match(/Font-Style:\s*(\w+)/i);
                    const sizeMatch = content.match(/Size:\s*(\d+)/i);
                    const lhMatch = content.match(/Line-height:\s*(\d+)/i);
                    if (fontMatch) current.figmaFont = fontMatch[1];
                    if (styleMatch) {
                        current.figmaFontStyle = styleMatch[1];
                        // Derive expected weight from font style name
                        const lower = styleMatch[1].toLowerCase();
                        if (FONT_STYLE_TO_WEIGHT[lower]) {
                            current.styles.fontWeight = FONT_STYLE_TO_WEIGHT[lower];
                        }
                    }
                    if (sizeMatch) current.figmaFontSize = sizeMatch[1] + 'px';
                    if (lhMatch) current.figmaLineHeight = lhMatch[1] + 'px';
                }
                continue;
            }

            // Semantic token reference
            if (isSemanticToken(content)) {
                if (current) {
                    current.semanticTokens.push(content);
                }
                continue;
            }

            // Noise - skip but don't break current block
            if (isNoise(content)) {
                continue;
            }

            // New element block
            if (current && hasVisualProperties(current.styles)) {
                blocks.push(current);
            }
            current = {
                name: content,
                semanticTokens: [],
                styles: {},
            };
        } else {
            // CSS content - merge into current block
            if (current) {
                const parsed = parseCSSBlock(token.content);
                Object.assign(current.styles, parsed);
            }
        }
    }

    // Push last block
    if (current && hasVisualProperties(current.styles)) {
        blocks.push(current);
    }

    // Filter: only keep blocks with meaningful visual properties
    const meaningful = blocks.filter(b => hasVisualProperties(b.styles));

    Logger.success(`Figma CSS parseado: ${meaningful.length} bloques visuales de ${blocks.length} totales`);

    if (outputJsonPath) {
        fs.writeFileSync(outputJsonPath, JSON.stringify(meaningful, null, 2));
    }

    return meaningful;
}

function hasVisualProperties(styles: Record<string, string>): boolean {
    return !!(
        styles.fontFamily || styles.color || styles.background ||
        styles.fontSize || styles.border || styles.borderRadius ||
        styles.padding || styles.gap
    );
}

// Permitir ejecución directa para pruebas
const isDirectRun = process.argv[1]?.endsWith('figmaParser.ts') || process.argv[1]?.endsWith('figmaParser.js');
if (isDirectRun) {
    const input = 'assets/css-obtained-from-figma.css';
    const output = 'output/figma-styles.json';
    if (fs.existsSync(input)) {
        parseFigmaCSS(input, output);
    } else {
        console.error(`No se encontro el archivo: ${input}`);
    }
}
