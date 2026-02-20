import * as fs from 'fs';
import { Finding } from '../types/index.js';
import { Logger } from '../utils/logger.js';

export class TokenValidator {
    private colorTokenMap: Map<string, string>;
    private validColors: Set<string>;
    private validFontSizes: Set<string>;
    private fontSizeMap: Map<string, string>;
    private validSpacing: Set<string>;
    private spacingTokenMap: Map<string, string>;
    private validRadius: Set<string>;
    private radiusTokenMap: Map<string, string>;
    private validBorderWidth: Set<string>;
    private borderWidthTokenMap: Map<string, string>;

    constructor(designSystemPath: string) {
        const ds = JSON.parse(fs.readFileSync(designSystemPath, 'utf-8'));

        this.colorTokenMap = new Map();
        this.extractColorTokens(ds.tokens.colors.palette, this.colorTokenMap);
        this.validColors = new Set(this.colorTokenMap.keys());
        this.validColors.add('#FFFFFF');
        this.validColors.add('transparent');

        this.fontSizeMap = new Map();
        for (const [key, sizes] of Object.entries(ds.tokens.typography.scale_definitions)) {
            this.fontSizeMap.set((sizes as any).desktop, key);
        }
        this.validFontSizes = new Set(this.fontSizeMap.keys());

        this.spacingTokenMap = new Map();
        for (const item of ds.tokens.spacing.scale) {
            this.spacingTokenMap.set(item.px, item.token);
        }
        this.spacingTokenMap.set('96px', '--sp-grid-margin');
        this.validSpacing = new Set(this.spacingTokenMap.keys());

        this.radiusTokenMap = new Map();
        for (const item of ds.tokens.borders.radius) {
            this.radiusTokenMap.set(item.value, item.token);
        }
        this.validRadius = new Set(this.radiusTokenMap.keys());

        this.borderWidthTokenMap = new Map();
        this.borderWidthTokenMap.set('0px', 'sin borde');
        for (const item of ds.tokens.borders.width) {
            this.borderWidthTokenMap.set(item.value, item.token);
        }
        this.validBorderWidth = new Set(this.borderWidthTokenMap.keys());

        Logger.info(`TokenValidator cargado: ${this.colorTokenMap.size} colores, ${this.validFontSizes.size} tamaños, ${this.validSpacing.size} spacings`);
    }

    getTokenReference(): string {
        const lines: string[] = [];

        lines.push('## TOKENS CSS DEL DESIGN SYSTEM (variables --sp-*)');
        lines.push('');
        lines.push('### Colores (usar como: color: var(--sp-token); o background: var(--sp-token);)');
        for (const [hex, token] of this.colorTokenMap) {
            lines.push(`  ${token}: ${hex}`);
        }

        lines.push('');
        lines.push('### Tipografía');
        lines.push('  Familias válidas: "Kiffo BDB" (corporativo), "Roboto" (producto), "sp-icons" (iconos)');
        lines.push('  Escala tipográfica (usar como: font-size: var(--sp-font-size-token);):');
        for (const [size, scale] of this.fontSizeMap) {
            lines.push(`  ${scale}: ${size}`);
        }

        lines.push('');
        lines.push('### Spacing (usar como: padding: var(--sp-spacing-N); margin: var(--sp-spacing-N); gap: var(--sp-spacing-N);)');
        for (const [px, token] of this.spacingTokenMap) {
            lines.push(`  ${token}: ${px}`);
        }

        lines.push('');
        lines.push('### Border Radius (usar como: border-radius: var(--sp-border-radius-N);)');
        for (const [value, token] of this.radiusTokenMap) {
            lines.push(`  ${token}: ${value}`);
        }

        lines.push('');
        lines.push('### Border Width (usar como: border-width: var(--sp-border-width-N);)');
        for (const [value, token] of this.borderWidthTokenMap) {
            if (value !== '0px') lines.push(`  ${token}: ${value}`);
        }

        return lines.join('\n');
    }

    private extractColorTokens(obj: any, tokenMap: Map<string, string>): void {
        if (Array.isArray(obj)) {
            for (const item of obj) {
                if (item.hex && item.token) {
                    tokenMap.set(item.hex.toUpperCase(), item.token);
                }
            }
        } else if (typeof obj === 'object' && obj !== null) {
            if (obj.hex && obj.token) {
                tokenMap.set(obj.hex.toUpperCase(), obj.token);
            }
            for (const [key, value] of Object.entries(obj)) {
                if (key !== 'hex' && key !== 'token' && key !== 'usage') {
                    this.extractColorTokens(value, tokenMap);
                }
            }
        }
    }

    validate(elements: any[]): Finding[] {
        // Deduplicar elementos con tag+class+styles idénticos
        const uniqueMap = new Map<string, { el: any; count: number }>();
        for (const el of elements) {
            const key = `${el.tag}|${el.class}|${JSON.stringify(el.styles)}`;
            const existing = uniqueMap.get(key);
            if (existing) {
                existing.count++;
            } else {
                uniqueMap.set(key, { el, count: 1 });
            }
        }

        const uniqueCount = uniqueMap.size;
        const totalCount = elements.length;
        if (uniqueCount < totalCount) {
            Logger.info(`Deduplicacion: ${totalCount} elementos → ${uniqueCount} unicos (${totalCount - uniqueCount} duplicados agrupados)`);
        }

        const findings: Finding[] = [];

        for (const { el, count } of uniqueMap.values()) {
            let name = this.getElementName(el);
            if (count > 1) {
                name = `${name} (x${count})`;
            }
            const s = el.styles;

            findings.push(this.validateColor(name, 'color', s.color));
            findings.push(this.validateColor(name, 'bg', s.bg));
            findings.push(this.validateFont(name, s.font));
            findings.push(this.validateFontSize(name, s.size));
            findings.push(this.validateSpacing(name, 'padding', s.padding));
            findings.push(this.validateSpacing(name, 'margin', s.margin));
            findings.push(this.validateSpacing(name, 'gap', s.gap));
            findings.push(this.validateRadius(name, s.radius));
            findings.push(...this.validateBorder(name, s.border));
        }

        const pass = findings.filter(f => f.status === 'PASS').length;
        const fail = findings.filter(f => f.status === 'FAIL').length;
        Logger.success(`Validacion completada: ${findings.length} propiedades | ${pass} PASS | ${fail} FAIL | ${uniqueCount} elementos unicos (de ${totalCount} extraidos)`);

        return findings;
    }

    private getElementName(el: any): string {
        const tag = el.tag;
        const cls = (el.class || '').toString().trim();
        const text = (el.text || '').trim();
        const mainClass = cls.split(' ')[0];

        if (mainClass && text) return `${tag}.${mainClass} '${text}'`;
        if (mainClass) return `${tag}.${mainClass}`;
        if (text) return `${tag} '${text}'`;
        return tag;
    }

    private validateColor(name: string, property: string, value: string): Finding {
        if (!value || value === 'transparent') {
            return { elementName: name, property, expected: 'transparent', actual: value || 'transparent', status: 'PASS', comment: 'Transparente es valido' };
        }

        const upper = value.toUpperCase();

        if (upper === '#FFFFFF') {
            return { elementName: name, property, expected: '#FFFFFF', actual: value, status: 'PASS', comment: 'Blanco es valido' };
        }

        const token = this.colorTokenMap.get(upper);
        if (token) {
            return { elementName: name, property, expected: `${token} (${upper})`, actual: value, status: 'PASS', comment: `Coincide con ${token}` };
        }

        return { elementName: name, property, expected: 'Token de paleta del DS', actual: value, status: 'FAIL', comment: `${value} no pertenece a ninguna paleta del design system` };
    }

    private validateFont(name: string, value: string): Finding {
        const lower = (value || '').toLowerCase();

        if (lower.includes('roboto')) {
            return { elementName: name, property: 'font', expected: 'Roboto (producto)', actual: value, status: 'PASS', comment: 'Variante de Roboto valida' };
        }
        if (lower.includes('kiffo')) {
            return { elementName: name, property: 'font', expected: 'Kiffo BDB (corporativo)', actual: value, status: 'PASS', comment: 'Variante de Kiffo valida' };
        }
        if (lower === 'sp-icons') {
            return { elementName: name, property: 'font', expected: 'sp-icons (iconos)', actual: value, status: 'PASS', comment: 'Fuente de iconos del DS' };
        }

        return { elementName: name, property: 'font', expected: 'Kiffo BDB / Roboto / sp-icons', actual: value, status: 'FAIL', comment: `"${value}" no es familia del design system` };
    }

    private validateFontSize(name: string, value: string): Finding {
        if (this.validFontSizes.has(value)) {
            const scale = this.fontSizeMap.get(value);
            return { elementName: name, property: 'size', expected: `${scale} (${value})`, actual: value, status: 'PASS', comment: `Escala tipografica ${scale}` };
        }

        return { elementName: name, property: 'size', expected: 'Escala: 16, 18, 20, 24, 32, 40, 48, 56 px', actual: value, status: 'FAIL', comment: `${value} fuera de la escala tipografica` };
    }

    private validateSpacing(name: string, property: string, value: string): Finding {
        const values = (value || '0px').split(/\s+/).filter(v => v !== '');

        const invalidValues: string[] = [];
        const tokenNames: string[] = [];

        for (const v of values) {
            if (v === 'normal' || v === 'auto') {
                tokenNames.push(v);
                continue;
            }
            if (this.validSpacing.has(v)) {
                tokenNames.push(this.spacingTokenMap.get(v) || v);
            } else {
                invalidValues.push(v);
            }
        }

        if (invalidValues.length === 0) {
            return { elementName: name, property, expected: tokenNames.join(' '), actual: value, status: 'PASS', comment: 'Valores dentro de la escala de spacing' };
        }

        return { elementName: name, property, expected: 'Escala: 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 80, 96, 120, 160 px', actual: value, status: 'FAIL', comment: `Fuera de escala: ${invalidValues.join(', ')}` };
    }

    private validateRadius(name: string, value: string): Finding {
        if (this.validRadius.has(value)) {
            const token = this.radiusTokenMap.get(value);
            return { elementName: name, property: 'radius', expected: `${token} (${value})`, actual: value, status: 'PASS', comment: 'Radius dentro de la escala' };
        }

        return { elementName: name, property: 'radius', expected: 'Escala: 0, 4, 8, 12, 16, 20, 24, 32, 40 px', actual: value, status: 'FAIL', comment: `${value} fuera de la escala de radius` };
    }

    private validateBorder(name: string, value: string): Finding[] {
        const parts = (value || '0px none transparent').split(/\s+/);
        const width = parts[0] || '0px';
        const style = parts[1] || 'none';
        const color = parts[2] || 'transparent';

        if (width === '0px' || style === 'none') {
            return [{ elementName: name, property: 'border', expected: 'Sin borde', actual: value, status: 'PASS', comment: 'Sin borde visible' }];
        }

        const findings: Finding[] = [];

        if (this.validBorderWidth.has(width)) {
            const token = this.borderWidthTokenMap.get(width);
            findings.push({ elementName: name, property: 'border-width', expected: `${token} (${width})`, actual: width, status: 'PASS', comment: 'Width dentro de la escala' });
        } else {
            findings.push({ elementName: name, property: 'border-width', expected: 'Escala: 0, 1, 2, 4 px', actual: width, status: 'FAIL', comment: `${width} fuera de escala de border-width` });
        }

        findings.push(this.validateColor(name, 'border-color', color));

        return findings;
    }
}
