import { Router, Request, Response } from 'express';
import { Config } from '../../core/config.js';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
    res.json({
        engine: Config.engine,
        comparisonMode: Config.comparisonMode,
        hasOpenaiKey: !!Config.openaiApiKey,
        hasGeminiKey: !!Config.geminiApiKey,
        paths: Config.paths,
        files: Config.files,
    });
});

router.put('/', (req: Request, res: Response) => {
    const { engine, comparisonMode } = req.body;
    if (engine && (engine === 'openai' || engine === 'gemini')) {
        (Config as any).engine = engine;
    }
    if (comparisonMode && ['figma', 'design-system', 'visual'].includes(comparisonMode)) {
        (Config as any).comparisonMode = comparisonMode;
    }
    res.json({
        engine: Config.engine,
        comparisonMode: Config.comparisonMode,
    });
});

export default router;
