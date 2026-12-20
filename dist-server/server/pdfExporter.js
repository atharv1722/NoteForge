import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
function escapeHtml(str) {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
export function detectChromiumExecutable() {
    const envCandidates = [
        process.env.CHROME_PATH,
        process.env.CHROMIUM_PATH,
        process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    ].filter((v) => Boolean(v && v.trim()));
    const localAppData = process.env.LOCALAPPDATA ?? '';
    const programFiles = process.env.PROGRAMFILES ?? 'C:\\Program Files';
    const programFilesX86 = process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)';
    const platformCandidates = process.platform === 'win32'
        ? [
            path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
            path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
            localAppData
                ? path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe')
                : '',
            path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
            path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
            localAppData
                ? path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
                : '',
            path.join(programFiles, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
        ]
        : process.platform === 'darwin'
            ? [
                '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
                '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
                '/Applications/Chromium.app/Contents/MacOS/Chromium',
                '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
            ]
            : [
                '/usr/bin/google-chrome',
                '/usr/bin/google-chrome-stable',
                '/usr/bin/chromium',
                '/usr/bin/chromium-browser',
                '/snap/bin/chromium',
                '/usr/bin/microsoft-edge',
                '/usr/bin/microsoft-edge-stable',
            ];
    for (const candidate of [...envCandidates, ...platformCandidates]) {
        if (candidate && fs.existsSync(candidate)) {
            return candidate;
        }
    }
    return null;
}
export function sanitizePdfFilename(title) {
    const cleaned = title
        .trim()
        .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
        .replace(/\s+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '');
    return `${cleaned || 'Untitled_Notes'}.pdf`;
}
export class NoBrowserBinaryError extends Error {
    constructor() {
        super('No local Chrome, Edge, or Chromium executable was detected.');
        this.name = 'NoBrowserBinaryError';
    }
}
export async function generateVectorPdf(options) {
    const executablePath = detectChromiumExecutable();
    if (!executablePath) {
        throw new NoBrowserBinaryError();
    }
    const browser = await chromium.launch({
        executablePath,
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--font-render-hinting=none',
        ],
    });
    try {
        const context = await browser.newContext({
            viewport: { width: 1120, height: 1440 },
            deviceScaleFactor: 2,
            colorScheme: 'light',
        });
        const page = await context.newPage();
        await page.goto(options.printUrl, {
            waitUntil: 'networkidle',
            timeout: 25000,
        });
        await page
            .waitForFunction(() => document.body?.getAttribute('data-print-ready') === 'true', undefined, { timeout: 15000 })
            .catch(() => undefined);
        // Brief settle frame so KaTeX layout & SVG raster/vector metrics finalize
        await page.evaluate(() => new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        }));
        await page.emulateMedia({ media: 'print' });
        const safeTitle = escapeHtml(options.pageTitle || 'Untitled');
        const headerTemplate = `
      <div style="width: 100%; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 8.5pt; color: #6B7280; padding: 0 15mm; display: flex; align-items: center; justify-content: space-between; border-bottom: 0.5px solid #E5E7EB; padding-bottom: 4px;">
        <span style="font-weight: 500; color: #374151; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 75%;">${safeTitle}</span>
        <span style="font-size: 7.5pt; color: #9CA3AF; letter-spacing: 0.04em;">NOTEFORGE LOCAL</span>
      </div>
    `;
        const footerTemplate = `
      <div style="width: 100%; font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; font-size: 8.5pt; color: #6B7280; padding: 0 15mm; display: flex; align-items: center; justify-content: flex-end;">
        <span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span>
      </div>
    `;
        const pdfBytes = await page.pdf({
            format: 'A4',
            printBackground: true,
            displayHeaderFooter: true,
            headerTemplate,
            footerTemplate,
            margin: {
                top: '20mm',
                bottom: '18mm',
                left: '15mm',
                right: '15mm',
            },
        });
        return Buffer.from(pdfBytes);
    }
    finally {
        await browser.close().catch(() => undefined);
    }
}
