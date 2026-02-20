import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { Logger } from '../utils/logger.js';

dotenv.config();

export interface ProjectConfig {
    engine: 'openai' | 'gemini';
    comparisonMode: 'figma' | 'design-system' | 'visual';
    openaiApiKey: string;
    geminiApiKey: string;
    paths: {
        assets: string;
        output: string;
        reports: string;
    };
    files: {
        figmaCSS: string;
        figmaImage: string;
        designSystem: string;
        webStyles: string;
        webScreenshot: string;
        webHTML: string;
        figmaStyles: string;
        visualDiff: string;
        visualSideBySide: string;
        visualOverlay: string;
    };
}

const BASE_DIR = process.cwd();

export const Config: ProjectConfig = {
    engine: (process.env.AI_ENGINE as 'openai' | 'gemini') || 'openai',
    comparisonMode: (process.env.COMPARISON_MODE as 'figma' | 'design-system' | 'visual') || 'figma',
    openaiApiKey: process.env.OPENAI_API_KEY || '',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    paths: {
        assets: path.join(BASE_DIR, 'assets'),
        output: path.join(BASE_DIR, 'output'),
        reports: path.join(BASE_DIR, 'reports'),
    },
    files: {
        figmaCSS: 'css-obtained-from-figma.css',
        figmaImage: 'captura-leads-figma.png',
        designSystem: 'design-systems-properties.json',
        webStyles: 'web-styles.json',
        webScreenshot: 'web-screenshot.png',
        webHTML: 'web-html.txt',
        figmaStyles: 'figma-styles.json',
        visualDiff: 'visual-diff.png',
        visualSideBySide: 'visual-side-by-side.png',
        visualOverlay: 'visual-overlay.png',
    }
};

export function validateConfig() {
    Logger.info('Validando configuración del sistema...');

    if (Config.engine === 'openai' && !Config.openaiApiKey) {
        throw new Error('OPENAI_API_KEY no encontrada en .env');
    }
    if (Config.engine === 'gemini' && !Config.geminiApiKey) {
        throw new Error('GEMINI_API_KEY no encontrada en .env');
    }

    // Verificar directorios
    Object.values(Config.paths).forEach(p => {
        if (!fs.existsSync(p)) {
            Logger.warn(`Creando directorio faltante: ${p}`);
            fs.mkdirSync(p, { recursive: true });
        }
    });

    // Verificar assets críticos según el modo
    if (Config.comparisonMode !== 'visual') {
        const dsPath = path.join(Config.paths.assets, Config.files.designSystem);
        if (!fs.existsSync(dsPath)) {
            throw new Error(`Asset de Design System no encontrado: ${dsPath}`);
        }
    }

    if (Config.comparisonMode === 'figma') {
        const figmaCSSPath = path.join(Config.paths.assets, Config.files.figmaCSS);
        if (!fs.existsSync(figmaCSSPath)) {
            throw new Error(`Asset crítico de Figma no encontrado: ${figmaCSSPath}`);
        }
    }

    if (Config.comparisonMode === 'visual') {
        const figmaImagePath = path.join(Config.paths.assets, Config.files.figmaImage);
        if (!fs.existsSync(figmaImagePath)) {
            throw new Error(`Imagen de Figma no encontrada para modo visual: ${figmaImagePath}`);
        }
    }

    Logger.success(`Configuración validada. Modo: ${Config.comparisonMode.toUpperCase()}`);
}
