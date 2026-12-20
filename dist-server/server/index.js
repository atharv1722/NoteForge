import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { createApiRouter } from './routes/api.js';
import { ASSETS_DIR, initializeWorkspaceStorage } from './storage.js';
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
function hasBuiltDist() {
    return fs.existsSync(DIST_INDEX);
}
async function listenOnAvailablePort(server, preferredPort, host, strictPort) {
    let candidate = preferredPort;
    for (let attempt = 0; attempt < 15; attempt++) {
        try {
            await new Promise((resolve, reject) => {
                const onError = (err) => {
                    server.off('listening', onListening);
                    reject(err);
                };
                const onListening = () => {
                    server.off('error', onError);
                    resolve();
                };
                server.once('error', onError);
                server.once('listening', onListening);
                server.listen(candidate, host);
            });
            const addr = server.address();
            if (addr && typeof addr === 'object') {
                return addr.port;
            }
            return candidate;
        }
        catch (err) {
            const code = err.code;
            if (code === 'EADDRINUSE' && !strictPort) {
                candidate++;
                continue;
            }
            throw err;
        }
    }
    throw new Error(`Could not find an available port starting at ${preferredPort}`);
}
async function bootstrap() {
    await initializeWorkspaceStorage();
    const app = express();
    let activePort = process.env.PORT ? Number(process.env.PORT) : 3456;
    const isHosted = Boolean(process.env.NODE_ENV === 'production' || process.env.PORT);
    const bindHost = process.env.HOST || (isHosted ? '0.0.0.0' : '127.0.0.1');
    const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean);
    app.use(cors({
        origin: (origin, callback) => {
            if (!origin ||
                origin.startsWith('http://127.0.0.1:') ||
                origin.startsWith('http://localhost:') ||
                allowedOrigins.includes(origin) ||
                (isHosted && allowedOrigins.length === 0)) {
                callback(null, true);
            }
            else {
                callback(new Error('Origin not allowed by NoteForge CORS policy'));
            }
        },
    }));
    app.use(express.json({ limit: '50mb' }));
    // Serve uploaded & seeded workspace binary assets directly from disk
    app.use('/assets', express.static(ASSETS_DIR, {
        maxAge: '1h',
        fallthrough: true,
    }));
    app.use('/assets', (_req, res) => {
        res.status(404).json({ error: 'Workspace asset not found' });
    });
    // Mount REST API
    app.use('/api', createApiRouter(() => activePort, () => hasBuiltDist()));
    // Serve built production frontend SPA when dist/ exists
    app.use(express.static(DIST_DIR));
    app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/') || req.path.startsWith('/assets/')) {
            next();
            return;
        }
        if (hasBuiltDist()) {
            res.sendFile(DIST_INDEX);
        }
        else {
            res.status(200).send('NoteForge Local API server is running. Open the Vite dev client (http://127.0.0.1:5173) or run "npm run build" for standalone mode.');
        }
    });
    const server = http.createServer(app);
    const strictPort = Boolean(process.env.STRICT_PORT === '1');
    activePort = await listenOnAvailablePort(server, activePort, bindHost, strictPort);
    console.log(`[NoteForge Local] Storage ready at ./workspace_data | Server listening on http://${bindHost}:${activePort}`);
}
bootstrap().catch((err) => {
    console.error('[NoteForge Local] Fatal startup error:', err);
    process.exit(1);
});
