import { EventEmitter } from 'events';
import { Response } from 'express';
import { AuditProgress } from '../../types/index.js';

export class ProgressEmitter {
    private clients: Set<Response> = new Set();
    private lastProgress: AuditProgress | null = null;

    addClient(res: Response) {
        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
        });
        res.write('\n');
        this.clients.add(res);

        // Send last known progress on connect
        if (this.lastProgress) {
            res.write(`data: ${JSON.stringify(this.lastProgress)}\n\n`);
        }

        res.on('close', () => {
            this.clients.delete(res);
        });
    }

    send(progress: AuditProgress) {
        this.lastProgress = progress;
        const data = `data: ${JSON.stringify(progress)}\n\n`;
        for (const client of this.clients) {
            client.write(data);
        }
    }

    sendLog(message: string) {
        const data = `event: log\ndata: ${JSON.stringify({ message })}\n\n`;
        for (const client of this.clients) {
            client.write(data);
        }
    }

    sendComplete(result: any) {
        const data = `event: complete\ndata: ${JSON.stringify(result)}\n\n`;
        for (const client of this.clients) {
            client.write(data);
        }
        this.lastProgress = null;
    }

    sendError(error: string) {
        const data = `event: error\ndata: ${JSON.stringify({ error })}\n\n`;
        for (const client of this.clients) {
            client.write(data);
        }
        this.lastProgress = null;
    }

    closeAll() {
        for (const client of this.clients) {
            client.end();
        }
        this.clients.clear();
    }
}
