import http from 'node:http';
import archiver from 'archiver';
import express from 'express';
import multer from 'multer';
import { serializePageToMarkdown } from '../../shared/markdownSerializer.js';
import { detectChromiumExecutable, generateVectorPdf, NoBrowserBinaryError, sanitizePdfFilename, } from '../pdfExporter.js';
import { createPage, deleteUploadedAsset, duplicatePage, emptyTrash, exportWorkspaceBundle, getMeta, getPage, getSettings, getStorageStatus, getTree, importWorkspaceBundle, moveTreeNode, permanentlyDeletePage, resetWorkspaceToBlank, restorePage, saveUploadedAsset, searchWorkspace, trashPage, updateMeta, updatePage, updateSettings, WORKSPACE_DIR, } from '../storage.js';
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024,
    },
});
function isSafeLocalOrigin(originUrl) {
    try {
        const parsed = new URL(originUrl);
        return ((parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
            (parsed.hostname === '127.0.0.1' ||
                parsed.hostname === 'localhost' ||
                parsed.hostname === '[::1]'));
    }
    catch {
        return false;
    }
}
function checkPortAlive(port) {
    return new Promise((resolve) => {
        const req = http.get({ host: '127.0.0.1', port, path: '/', timeout: 400 }, (res) => {
            res.resume();
            resolve((res.statusCode ?? 500) < 500);
        });
        req.on('error', () => resolve(false));
        req.on('timeout', () => {
            req.destroy();
            resolve(false);
        });
    });
}
export function createApiRouter(getServerPort, hasBuiltDist) {
    const router = express.Router();
    router.get('/health', (_req, res) => {
        const chromePath = detectChromiumExecutable();
        res.json({
            status: 'ok',
            mode: 'local-disk',
            chromiumAvailable: Boolean(chromePath),
            chromiumExecutable: chromePath ? 'detected' : null,
            workspaceDir: WORKSPACE_DIR,
        });
    });
    router.get('/storage/status', async (_req, res) => {
        try {
            const status = await getStorageStatus();
            res.json(status);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.get('/meta', async (_req, res) => {
        try {
            const meta = await getMeta();
            res.json(meta);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.put('/meta', async (req, res) => {
        try {
            const meta = await updateMeta(req.body ?? {});
            res.json(meta);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.get('/settings', async (_req, res) => {
        try {
            const settings = await getSettings();
            res.json(settings);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.put('/settings', async (req, res) => {
        try {
            const settings = await updateSettings(req.body ?? {});
            res.json(settings);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.get('/tree', async (_req, res) => {
        try {
            const tree = await getTree();
            res.json(tree);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.post('/pages', async (req, res) => {
        try {
            const created = await createPage(req.body ?? {});
            res.status(201).json(created);
        }
        catch (err) {
            res.status(400).json({ error: String(err) });
        }
    });
    router.get('/pages/:id', async (req, res) => {
        try {
            const page = await getPage(String(req.params.id));
            if (!page) {
                res.status(404).json({ error: 'Page not found' });
                return;
            }
            res.json(page);
        }
        catch (err) {
            res.status(400).json({ error: String(err) });
        }
    });
    router.put('/pages/:id', async (req, res) => {
        try {
            const updated = await updatePage(String(req.params.id), req.body ?? {});
            res.json(updated);
        }
        catch (err) {
            const msg = String(err);
            res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
        }
    });
    router.post('/pages/:id/duplicate', async (req, res) => {
        try {
            const duplicated = await duplicatePage(String(req.params.id));
            res.status(201).json(duplicated);
        }
        catch (err) {
            res.status(400).json({ error: String(err) });
        }
    });
    router.post('/pages/:id/move', async (req, res) => {
        try {
            const { parentId = null, index = 0 } = req.body ?? {};
            const tree = await moveTreeNode(String(req.params.id), parentId, Number(index));
            res.json({ tree });
        }
        catch (err) {
            res.status(400).json({ error: String(err) });
        }
    });
    router.post('/pages/:id/trash', async (req, res) => {
        try {
            const tree = await trashPage(String(req.params.id));
            res.json({ tree });
        }
        catch (err) {
            res.status(400).json({ error: String(err) });
        }
    });
    router.post('/pages/:id/restore', async (req, res) => {
        try {
            const tree = await restorePage(String(req.params.id));
            res.json({ tree });
        }
        catch (err) {
            res.status(400).json({ error: String(err) });
        }
    });
    router.delete('/pages/:id', async (req, res) => {
        try {
            const tree = await permanentlyDeletePage(String(req.params.id));
            res.json({ tree });
        }
        catch (err) {
            res.status(400).json({ error: String(err) });
        }
    });
    router.delete('/trash', async (_req, res) => {
        try {
            const tree = await emptyTrash();
            res.json({ tree });
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.get('/search', async (req, res) => {
        try {
            const q = typeof req.query.q === 'string' ? req.query.q : '';
            const results = await searchWorkspace(q);
            res.json({ results });
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.post('/assets', upload.single('file'), async (req, res) => {
        try {
            if (!req.file) {
                res.status(400).json({ error: 'No file uploaded under field "file"' });
                return;
            }
            const saved = await saveUploadedAsset({
                originalName: req.file.originalname,
                mimeType: req.file.mimetype,
                buffer: req.file.buffer,
            });
            res.status(200).json(saved);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.delete('/assets/:filename', async (req, res) => {
        try {
            await deleteUploadedAsset(String(req.params.filename));
            res.json({ ok: true });
        }
        catch (err) {
            res.status(400).json({ error: String(err) });
        }
    });
    router.get('/workspace/export', async (_req, res) => {
        try {
            const bundle = await exportWorkspaceBundle();
            res.json(bundle);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.post('/workspace/import', async (req, res) => {
        try {
            const result = await importWorkspaceBundle(req.body);
            res.json(result);
        }
        catch (err) {
            res.status(400).json({
                error: err instanceof Error ? err.message : String(err),
            });
        }
    });
    router.post('/workspace/reset', async (_req, res) => {
        try {
            const result = await resetWorkspaceToBlank();
            res.json(result);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.get('/backup', (_req, res) => {
        const dateStamp = new Date().toISOString().slice(0, 10);
        const zipFilename = `noteforge-workspace-backup-${dateStamp}.zip`;
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);
        const archive = archiver('zip', { zlib: { level: 9 } });
        archive.on('error', (err) => {
            if (!res.headersSent) {
                res.status(500).json({ error: String(err) });
            }
            else {
                res.end();
            }
        });
        archive.pipe(res);
        archive.directory(WORKSPACE_DIR, 'workspace_data');
        void archive.finalize();
    });
    router.get('/export/markdown/:pageId', async (req, res) => {
        try {
            const pageId = String(req.params.pageId);
            const page = await getPage(pageId);
            if (!page) {
                res.status(404).json({ error: 'Page not found' });
                return;
            }
            const tree = await getTree();
            const markdown = serializePageToMarkdown(page, tree.nodes);
            const mdFilename = sanitizePdfFilename(page.title).replace(/\.pdf$/i, '.md');
            res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="${mdFilename}"`);
            res.status(200).send(markdown);
        }
        catch (err) {
            res.status(500).json({ error: String(err) });
        }
    });
    router.post('/export/pdf/:pageId', async (req, res) => {
        try {
            const pageId = String(req.params.pageId);
            const page = await getPage(pageId);
            if (!page) {
                res.status(404).json({ error: 'Page not found' });
                return;
            }
            const bodyOrigin = typeof req.body?.clientOrigin === 'string' ? req.body.clientOrigin : '';
            const headerOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
            let baseOrigin = '';
            if (bodyOrigin && isSafeLocalOrigin(bodyOrigin)) {
                baseOrigin = bodyOrigin.replace(/\/$/, '');
            }
            else if (headerOrigin && isSafeLocalOrigin(headerOrigin)) {
                baseOrigin = headerOrigin.replace(/\/$/, '');
            }
            else if (await checkPortAlive(5173)) {
                baseOrigin = 'http://127.0.0.1:5173';
            }
            else if (hasBuiltDist()) {
                baseOrigin = `http://127.0.0.1:${getServerPort()}`;
            }
            else {
                baseOrigin = `http://127.0.0.1:${getServerPort()}`;
            }
            const printUrl = `${baseOrigin}/print/${encodeURIComponent(pageId)}`;
            const pdfBuffer = await generateVectorPdf({
                printUrl,
                pageTitle: page.title || 'Untitled',
            });
            const pdfFilename = sanitizePdfFilename(page.title || 'Untitled');
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="${pdfFilename}"`);
            res.setHeader('Content-Length', String(pdfBuffer.length));
            res.status(200).end(pdfBuffer);
        }
        catch (err) {
            if (err instanceof NoBrowserBinaryError) {
                res.status(503).json({
                    error: err.message,
                    fallback: 'browser-print',
                    printUrl: `/print/${encodeURIComponent(String(req.params.pageId))}`,
                });
                return;
            }
            res.status(500).json({
                error: err instanceof Error ? err.message : String(err),
            });
        }
    });
    return router;
}
