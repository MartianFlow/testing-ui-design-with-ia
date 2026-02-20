import * as path from 'path';
import * as fs from 'fs';
import { spawn, ChildProcess } from 'child_process';
import { chromium, Browser, BrowserContext, Page } from '@playwright/test';
import { Logger } from '../utils/logger.js';

export class BrowserService {
    private browser: Browser | null = null;
    private context: BrowserContext | null = null;
    private page: Page | null = null;
    private chromeProcess: ChildProcess | null = null;

    /**
     * Detecta la ruta del ejecutable de Chrome según el sistema operativo
     * Soporta override mediante la variable de entorno CHROME_PATH
     */
    private getChromePath(): string {
        // 1. Verificar variable de entorno (mayor prioridad)
        if (process.env.CHROME_PATH) {
            Logger.info(`Usando Chrome desde variable de entorno: ${process.env.CHROME_PATH}`);
            return process.env.CHROME_PATH;
        }

        const platform = process.platform;
        let possiblePaths: string[] = [];

        // 2. Definir rutas según el sistema operativo
        if (platform === 'darwin') {
            // macOS
            possiblePaths = [
                '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
                '/Applications/Chromium.app/Contents/MacOS/Chromium',
            ];
        } else if (platform === 'win32') {
            // Windows - múltiples ubicaciones posibles
            const programFiles = process.env['PROGRAMFILES'] || 'C:\\Program Files';
            const programFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
            const localAppData = process.env['LOCALAPPDATA'] || '';

            possiblePaths = [
                path.join(programFiles, 'Google\\Chrome\\Application\\chrome.exe'),
                path.join(programFilesX86, 'Google\\Chrome\\Application\\chrome.exe'),
                path.join(localAppData, 'Google\\Chrome\\Application\\chrome.exe'),
            ];
        } else if (platform === 'linux') {
            // Linux - varias distribuciones
            possiblePaths = [
                '/usr/bin/google-chrome',
                '/usr/bin/google-chrome-stable',
                '/usr/bin/chromium',
                '/usr/bin/chromium-browser',
                '/snap/bin/chromium',
            ];
        } else {
            throw new Error(`Sistema operativo no soportado: ${platform}`);
        }

        // 3. Buscar el primer ejecutable que existe
        for (const chromePath of possiblePaths) {
            if (fs.existsSync(chromePath)) {
                Logger.info(`Chrome encontrado en: ${chromePath}`);
                return chromePath;
            }
        }

        // 4. Si no se encuentra, lanzar error con información útil
        throw new Error(
            `No se pudo encontrar Chrome en el sistema (${platform}).\n` +
            `Rutas verificadas: ${possiblePaths.join(', ')}\n` +
            `Solución: Define la variable de entorno CHROME_PATH con la ruta correcta.`
        );
    }

    async init(headless = false): Promise<Page> {
        Logger.info('Iniciando navegador Chrome vía CDP');
        const userDataDir = path.join(process.cwd(), '.browser-data');
        const debugPort = 9222;

        // Lanzar Chrome manualmente para evitar flags de automatización de Playwright
        const chromePath = this.getChromePath();
        const args = [
            `--remote-debugging-port=${debugPort}`,
            `--user-data-dir=${userDataDir}`,
            '--window-size=1360,1080',
            '--no-first-run',
            '--no-default-browser-check',
        ];
        if (headless) args.push('--headless=new');

        this.chromeProcess = spawn(chromePath, args, {
            detached: false,
            stdio: 'ignore'
        });

        // Esperar a que Chrome esté listo
        await this.waitForDebugPort(debugPort);

        // Conectar Playwright vía CDP
        this.browser = await chromium.connectOverCDP(`http://localhost:${debugPort}`);
        this.context = this.browser.contexts()[0];
        this.page = this.context.pages()[0] || await this.context.newPage();
        await this.page.setViewportSize({ width: 1360, height: 1080 });

        // Capturar errores y logs de consola del navegador para diagnóstico
        this.page.on('console', msg => {
            if (msg.type() === 'error') {
                Logger.error(`[BROWSER CONSOLE] ${msg.text()}`);
            }
        });
        this.page.on('pageerror', error => {
            Logger.error(`[BROWSER PAGE ERROR] ${error.message}`);
        });
        this.page.on('requestfailed', request => {
            Logger.warn(`[REQUEST FAILED] ${request.url()} - ${request.failure()?.errorText}`);
        });

        return this.page;
    }

    private async waitForDebugPort(port: number, timeout = 15000): Promise<void> {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            try {
                const response = await fetch(`http://localhost:${port}/json/version`);
                if (response.ok) return;
            } catch {
                // Chrome aún no está listo
            }
            await new Promise(resolve => setTimeout(resolve, 300));
        }
        throw new Error(`Chrome no respondió en el puerto ${port} después de ${timeout}ms`);
    }

    async close() {
        if (this.browser) {
            Logger.info('Desconectando de Chrome...');
            await this.browser.close();
        }
        if (this.chromeProcess) {
            Logger.info('Cerrando proceso de Chrome...');
            this.chromeProcess.kill();
            this.chromeProcess = null;
        }
    }

    getPage(): Page {
        if (!this.page) throw new Error('Browser no iniciado.');
        return this.page;
    }

    getContext(): BrowserContext {
        if (!this.context) throw new Error('Context no iniciado.');
        return this.context;
    }
}
