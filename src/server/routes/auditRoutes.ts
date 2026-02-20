import { Router, Request, Response } from 'express';
import { AuditService } from '../services/auditService.js';
import { RuntimeConfig } from '../../types/index.js';
import { Config } from '../../core/config.js';

const router = Router();
const auditService = new AuditService();

router.post('/start', async (req: Request, res: Response) => {
    try {
        const { engine, comparisonMode, targetUrl, headless } = req.body;
        const config: RuntimeConfig = {
            engine: engine || Config.engine,
            comparisonMode: comparisonMode || Config.comparisonMode,
            targetUrl: targetUrl || undefined,
            headless: headless ?? !!targetUrl,
        };
        await auditService.start(config);
        res.json({ status: 'started', config });
    } catch (error: any) {
        res.status(409).json({ error: error.message });
    }
});

router.post('/continue', (_req: Request, res: Response) => {
    try {
        auditService.continueNavigation();
        res.json({ status: 'continued' });
    } catch (error: any) {
        res.status(400).json({ error: error.message });
    }
});

router.get('/status', (_req: Request, res: Response) => {
    res.json(auditService.getStatus());
});

router.get('/progress', (_req: Request, res: Response) => {
    auditService.progress.addClient(res);
});

router.post('/abort', (_req: Request, res: Response) => {
    auditService.abort();
    res.json({ status: 'aborted' });
});

export default router;
