import { Page, CDPSession } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { Config } from './config.js';
import { Logger } from '../utils/logger.js';

export class CaptureService {
    constructor(private page: Page) {}

    async captureComputedStyles(): Promise<void> {
        Logger.info('Extrayendo estructura jerárquica del DOM y estilos computados...');
        
        // Usamos un string para evitar que tsx inyecte helpers de Node (como __name) en el navegador
        const domTree = await this.page.evaluate(`(() => {
            function extractElement(el) {
                const style = window.getComputedStyle(el);
                const rect = el.getBoundingClientRect();

                // Ignorar elementos no visibles o ruidosos
                if (rect.width === 0 || rect.height === 0 || style.display === 'none' || style.visibility === 'hidden') {
                    return null;
                }

                const data = {
                    tagName: el.tagName,
                    id: el.id,
                    className: el.className,
                    text: (el.childNodes.length === 1 && el.childNodes[0].nodeType === 3) ? el.textContent.trim() : '',
                    rect: {
                        x: Math.round(rect.x),
                        y: Math.round(rect.y),
                        width: Math.round(rect.width),
                        height: Math.round(rect.height)
                    },
                    styles: {
                        display: style.display,
                        flexDirection: style.flexDirection,
                        alignItems: style.alignItems,
                        justifyContent: style.justifyContent,
                        fontSize: style.fontSize,
                        fontWeight: style.fontWeight,
                        fontFamily: style.fontFamily,
                        color: style.color,
                        backgroundColor: style.backgroundColor,
                        padding: style.padding,
                        margin: style.margin,
                        gap: style.gap,
                        borderRadius: style.borderRadius,
                        border: style.border,
                        boxShadow: style.boxShadow,
                        opacity: style.opacity,
                        position: style.position,
                        zIndex: style.zIndex
                    },
                    children: []
                };

                for (let i = 0; i < el.children.length; i++) {
                    const childData = extractElement(el.children[i]);
                    if (childData) {
                        data.children.push(childData);
                    }
                }

                return data;
            }

            return extractElement(document.body);
        })()`);

        const outputPath = path.join(Config.paths.output, Config.files.webStyles);
        fs.writeFileSync(outputPath, JSON.stringify(domTree, null, 2));
    }

    async captureDesignSystemStyles(): Promise<void> {
        Logger.info('Extrayendo estilos planos con Shadow DOM (modo Design System)...');

        const flatStyles = await this.page.evaluate(`(() => {
            const rgbToHex = (rgb) => {
                if (!rgb || rgb.includes('rgba(0, 0, 0, 0)') || rgb === 'transparent') return 'transparent';
                const vals = rgb.match(/\\d+/g);
                return vals ? "#" + vals.slice(0,3).map(x => parseInt(x).toString(16).padStart(2, '0')).join('').toUpperCase() : rgb;
            };

            const SKIP_TAGS = new Set([
                'html','head','body','script','style','meta','link','noscript','title','base',
                'br','hr','svg','path','circle','rect','polygon','ellipse','line','defs',
                'clippath','use','g','marker','symbol','foreignobject',
                'app-root','router-outlet','slot',
                'option','optgroup'
            ]);

            const INTERACTIVE_TAGS = new Set(['button','input','select','textarea']);
            const TEXT_SEMANTIC_TAGS = new Set(['h1','h2','h3','h4','h5','h6','p','label']);
            const ICON_CLASSES = new Set(['path1','path2','path3']);

            const auditElement = (el) => {
                const style = window.getComputedStyle(el);
                const rect = el.getBoundingClientRect();

                return {
                    tag: el.tagName.toLowerCase(),
                    class: el.className || '',
                    text: el.childNodes[0]?.nodeValue?.trim()?.substring(0, 50) || '',
                    styles: {
                        "color": rgbToHex(style.color),
                        "bg": rgbToHex(style.backgroundColor),
                        "font": style.fontFamily.split(',')[0].replace(/"/g, ""),
                        "size": style.fontSize,
                        "weight": style.fontWeight,
                        "padding": style.padding,
                        "margin": style.margin,
                        "gap": style.gap !== 'normal' ? style.gap : '0px',
                        "radius": style.borderRadius,
                        "border": style.borderTopWidth + " " + style.borderTopStyle + " " + rgbToHex(style.borderTopColor),
                        "width": Math.round(rect.width) + "px",
                        "display": style.display
                    }
                };
            };

            const scan = (root, results = []) => {
                const elements = root.querySelectorAll('*');
                elements.forEach(el => {
                    const style = window.getComputedStyle(el);

                    if (style.display === 'none') {
                        if (el.shadowRoot) scan(el.shadowRoot, results);
                        return;
                    }

                    const tag = el.tagName.toLowerCase();

                    if (SKIP_TAGS.has(tag)) {
                        if (el.shadowRoot) scan(el.shadowRoot, results);
                        return;
                    }

                    const cls = (typeof el.className === 'string' ? el.className : '').trim();
                    if (ICON_CLASSES.has(cls)) return;

                    const text = el.childNodes[0]?.nodeValue?.trim() || '';

                    let shouldInclude = false;

                    if (INTERACTIVE_TAGS.has(tag)) shouldInclude = true;
                    else if (TEXT_SEMANTIC_TAGS.has(tag)) shouldInclude = true;
                    else if (tag === 'a' && text) shouldInclude = true;
                    else if (text) shouldInclude = true;
                    else {
                        const bg = rgbToHex(style.backgroundColor);
                        const hasStyledBg = bg !== 'transparent' && bg !== '#FFFFFF' && bg !== '#000000';
                        const hasBorder = style.borderTopWidth !== '0px' && style.borderTopStyle !== 'none';
                        const hasRadius = style.borderRadius !== '0px';
                        if (hasStyledBg || hasBorder || hasRadius) shouldInclude = true;
                    }

                    if (shouldInclude) {
                        results.push(auditElement(el));
                    }

                    if (el.shadowRoot) {
                        scan(el.shadowRoot, results);
                    }
                });
                return results;
            };

            return scan(document);
        })()`);

        const outputPath = path.join(Config.paths.output, Config.files.webStyles);
        fs.writeFileSync(outputPath, JSON.stringify(flatStyles, null, 2));
        Logger.success(`Estilos planos extraídos: ${Array.isArray(flatStyles) ? flatStyles.length : 0} elementos`);
    }

    async captureHTML(): Promise<void> {
        Logger.info('Extrayendo HTML completo con Shadow DOM...');

        const html = await this.page.evaluate(`(() => {
            function getRecursiveHTML(node) {
                let html = "";

                const clone = node.cloneNode(false);
                const openingTag = clone.outerHTML.split('></')[0] + '>';
                html += openingTag;

                if (node.shadowRoot) {
                    for (let child of node.shadowRoot.childNodes) {
                        if (child.nodeType === 1) {
                            html += getRecursiveHTML(child);
                        } else if (child.nodeType === 3) {
                            html += child.textContent;
                        }
                    }
                }

                for (let child of node.childNodes) {
                    if (child.nodeType === 1) {
                        html += getRecursiveHTML(child);
                    } else if (child.nodeType === 3) {
                        html += child.textContent;
                    }
                }

                const closingTag = '</' + node.tagName.toLowerCase() + '>';
                if (!openingTag.endsWith('/>')) html += closingTag;

                return html;
            }

            const root = document.querySelector('app-root') || document.body;
            return getRecursiveHTML(root);
        })()`);

        const outputPath = path.join(Config.paths.output, Config.files.webHTML);
        fs.writeFileSync(outputPath, html as string);
        Logger.success('HTML con Shadow DOM extraído correctamente.');
    }

    async captureScreenshot(): Promise<string> {
        const screenshotPath = path.join(Config.paths.output, Config.files.webScreenshot);
        Logger.info(`Capturando screenshot en: ${screenshotPath}`);
        await this.page.screenshot({ path: screenshotPath, fullPage: true });
        return screenshotPath;
    }
}
