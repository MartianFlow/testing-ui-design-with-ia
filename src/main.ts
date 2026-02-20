import * as readline from 'readline';
import { Config } from './core/config.js';
import { Logger } from './utils/logger.js';
import { AuditEngine } from './core/auditEngine.js';

const waitForUser = (query: string) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise(resolve => rl.question(query, (ans: string) => { rl.close(); resolve(ans); }));
};

async function startInteractiveAudit() {
    Logger.info('--- INICIANDO REVISION DE DISEÑO IA  ---');

    const engine = new AuditEngine({
        engine: Config.engine,
        comparisonMode: Config.comparisonMode,
        headless: false,
    });

    engine.on('waiting-navigation', async () => {
        await waitForUser('👉 Cuando estés en la pantalla que quieres comparar, presiona ENTER aquí...');
        Logger.success('🚀 Iniciando proceso automatizado de captura...');
        engine.continueAfterNavigation();
    });

    try {
        const result = await engine.start();
        Logger.success('--- AUDITORIA COMPLETADA ---');
        Logger.info(`Reporte generado: ${result.pdfPath}`);
    } catch (error: any) {
        Logger.error('Fallo crítico en el proceso de auditoría:', error);
        process.exit(1);
    }
}

startInteractiveAudit();
