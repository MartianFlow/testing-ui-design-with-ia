import { Router, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { Config } from '../../core/config.js';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
    const reportsDir = Config.paths.reports;
    if (!fs.existsSync(reportsDir)) {
        res.json([]);
        return;
    }
    const files = fs.readdirSync(reportsDir)
        .filter(name => name.endsWith('.pdf'))
        .map(name => {
            const filePath = path.join(reportsDir, name);
            const stat = fs.statSync(filePath);
            const isVisual = name.startsWith('visual-');
            const engineMatch = name.match(/-(openai|gemini)-/);
            return {
                name,
                size: stat.size,
                modified: stat.mtime.toISOString(),
                mode: isVisual ? 'visual' : 'token',
                engine: engineMatch ? engineMatch[1] : 'unknown',
            };
        })
        .sort((a, b) => new Date(b.modified).getTime() - new Date(a.modified).getTime());
    res.json(files);
});

router.get('/:name', (req: Request, res: Response) => {
    const name = req.params.name as string;
    const filePath = path.join(Config.paths.reports, name);
    if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Report not found' });
        return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.sendFile(filePath);
});

router.get('/:name/download', (req: Request, res: Response) => {
    const name = req.params.name as string;
    const filePath = path.join(Config.paths.reports, name);
    if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Report not found' });
        return;
    }
    res.download(filePath, name);
});

router.delete('/:name', (req: Request, res: Response) => {
    const name = req.params.name as string;
    const filePath = path.join(Config.paths.reports, name);
    if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'Report not found' });
        return;
    }
    fs.unlinkSync(filePath);
    res.json({ deleted: name });
});

export default router;
