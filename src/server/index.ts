import express from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { Logger } from '../utils/logger.js';
import configRoutes from './routes/configRoutes.js';
import assetRoutes from './routes/assetRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import reportRoutes from './routes/reportRoutes.js';

const app = express();
const PORT = parseInt(process.env.PORT || '3200', 10);

app.use(express.json());

// API routes
app.use('/api/config', configRoutes);
app.use('/api/assets', assetRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/reports', reportRoutes);

// Serve built frontend (production)
const webDist = path.join(process.cwd(), 'web', 'dist');
if (fs.existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(webDist, 'index.html'));
    });
}

app.listen(PORT, () => {
    Logger.success(`Server running on http://localhost:${PORT}`);
    if (fs.existsSync(webDist)) {
        Logger.info(`Serving frontend from ${webDist}`);
    } else {
        Logger.info('No frontend build found. Run "npm run build" to build the web UI.');
        Logger.info(`API available at http://localhost:${PORT}/api`);
    }
});
