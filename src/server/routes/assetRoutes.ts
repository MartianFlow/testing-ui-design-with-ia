import { Router, Request, Response } from 'express';
import multer from 'multer';
import * as fs from 'fs';
import * as path from 'path';
import { Config } from '../../core/config.js';

const router = Router();

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        if (!fs.existsSync(Config.paths.assets)) {
            fs.mkdirSync(Config.paths.assets, { recursive: true });
        }
        cb(null, Config.paths.assets);
    },
    filename: (_req, file, cb) => {
        cb(null, file.originalname);
    },
});

const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

router.get('/', (_req: Request, res: Response) => {
    const assetsDir = Config.paths.assets;
    if (!fs.existsSync(assetsDir)) {
        res.json([]);
        return;
    }
    const files = fs.readdirSync(assetsDir).map(name => {
        const filePath = path.join(assetsDir, name);
        const stat = fs.statSync(filePath);
        return {
            name,
            size: stat.size,
            modified: stat.mtime.toISOString(),
            type: path.extname(name).toLowerCase(),
        };
    });
    res.json(files);
});

router.post('/upload', upload.single('file'), (req: Request, res: Response) => {
    if (!req.file) {
        res.status(400).json({ error: 'No file provided' });
        return;
    }
    res.json({
        name: req.file.originalname,
        size: req.file.size,
        path: req.file.path,
    });
});

router.get('/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename as string;
    const filePath = path.join(Config.paths.assets, filename);
    if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'File not found' });
        return;
    }
    res.sendFile(filePath);
});

router.delete('/:filename', (req: Request, res: Response) => {
    const filename = req.params.filename as string;
    const filePath = path.join(Config.paths.assets, filename);
    if (!fs.existsSync(filePath)) {
        res.status(404).json({ error: 'File not found' });
        return;
    }
    fs.unlinkSync(filePath);
    res.json({ deleted: filename });
});

export default router;
