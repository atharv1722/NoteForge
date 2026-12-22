import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import JSZip from 'jszip';
import { chromium } from 'playwright-core';
import { detectChromiumExecutable } from '../server/pdfExporter';
import { serializePageToMarkdown } from '../shared/markdownSerializer';
import {
  csvToProseMirrorDoc,
  markdownToPageDoc,
  parseFrontmatter,
  stripNotionUuid,
} from '../src/importers/markdownToProseMirror';
import { csvToDatabaseData } from '../src/importers/csvToDatabase';
import { extractFlashcardsFromDoc } from '../src/components/Modals/FlashcardsModal';
import {
  evaluateFormulaExpression,
  evaluateRowFormula,
} from '../src/database/formulaEngine';
import {
  applyRelationCellChange,
  computeRollupValue,
  ensureTwoWayReciprocalProperty,
} from '../src/database/relationRollupEngine';
import type { DatabaseData } from '../shared/types';
import type { DatabaseRegistryEntry } from '../src/database/databaseStore';

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

function record(name: string, passed: boolean, detail = ''): void {
  results.push({ name, passed, detail });
  const badge = passed ? 'PASS' : 'FAIL';
  console.log(`[${badge}] ${name}${detail ? ` — ${detail}` : ''}`);
}

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

function startStaticServer(distDir: string): Promise<{ server: http.Server; url: string }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      // Explicitly return 404 on /api/* so the client boots into IndexedDB fallback mode
      if (urlPath.startsWith('/api/')) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'static verify mode' }));
        return;
      }

      let filePath = path.join(distDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_MAP[ext] ?? 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind ephemeral port'));
        return;
      }
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function createMockNotionZip(): Promise<{ zipPath: string; buffer: Buffer }> {
  const zip = new JSZip();
  const parentFolder = 'Algorithms 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d';
  const parentMdPath = `${parentFolder}.md`;
  const subMdPath = `${parentFolder}/Graphs 9f8e7d6c5b4a39281726354453627180.md`;
  const svgPath = `${parentFolder}/diagram.svg`;

  const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="240" height="80" rx="8" fill="#2383E2"/><text x="120" y="45" fill="#fff" font-size="16" text-anchor="middle">NoteForge Asset</text></svg>`;

  const parentMd = `---
title: Algorithms
icon: "📘"
tags: cs, notes
---

# Algorithms 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d

Overview with inline math $O(n \\log n)$ and link to [Graphs](./Algorithms%201a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d/Graphs%209f8e7d6c5b4a39281726354453627180.md).

$$
\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}
$$

> 💡 Key insight callout

- [x] Verify importer
- [ ] Review complexity

<details>
<summary>Proof Sketch</summary>

Inductive step holds for all $n \\ge 1$.

</details>

\`\`\`c
#include <stdio.h>
int main() {
  printf("hello\\n");
  return 0;
}
\`\`\`

| Algorithm | Time |
| :--- | ---: |
| Merge Sort | $O(n \\log n)$ |

![Sample Diagram](./Algorithms%201a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d/diagram.svg)
`;

  const subMd = `# Graphs 9f8e7d6c5b4a39281726354453627180

BFS and DFS traversal notes.
`;

  const csvContent = `Course,Credits,Grade\nAlgorithms,4,A\nSignals,3,"A-"\n`;

  zip.file(parentMdPath, parentMd);
  zip.file(subMdPath, subMd);
  zip.file(svgPath, svgContent);
  zip.file('Grades 00112233445566778899aabbccddeeff.csv', csvContent);

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  const zipPath = path.join(os.tmpdir(), `noteforge-verify-${Date.now()}.zip`);
  fs.writeFileSync(zipPath, buffer);
  return { zipPath, buffer };
}

async function createNestedNotionZip(): Promise<string> {
  const inner = new JSZip();
  inner.file(
    'Nested Note aabbccddeeff00112233445566778899.md',
    '# Nested Note aabbccddeeff00112233445566778899\n\nUnwrapped 2 levels deep.'
  );
  const innerBuf = await inner.generateAsync({ type: 'nodebuffer' });

  const mid = new JSZip();
  mid.file('Export-inner.zip', innerBuf);
  mid.file('.DS_Store', 'junk');
  const midBuf = await mid.generateAsync({ type: 'nodebuffer' });

  const outer = new JSZip();
  outer.file('ExportBlock-1234.zip', midBuf);
  outer.file('__MACOSX/._ExportBlock-1234.zip', 'junk');
  const outerBuf = await outer.generateAsync({ type: 'nodebuffer' });

  const nestedPath = path.join(os.tmpdir(), `noteforge-nested-${Date.now()}.zip`);
  fs.writeFileSync(nestedPath, outerBuf);
  return nestedPath;
}

async function createHtmlOnlyZip(): Promise<string> {
  const zip = new JSZip();
  zip.file('My Notion Page 11223344556677889900aabbccddeeff.html', '<html><body><h1>HTML export</h1></body></html>');
  zip.file('image.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="#888"/></svg>');
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  const htmlZipPath = path.join(os.tmpdir(), `noteforge-html-${Date.now()}.zip`);
  fs.writeFileSync(htmlZipPath, buf);
  return htmlZipPath;
}

async function runUnitChecks(): Promise<void> {
  // 1. UUID Stripping
  const stripped = stripNotionUuid('Lecture Notes 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d.md');
  record('UUID stripping on filenames', stripped === 'Lecture Notes', `got "${stripped}"`);

  // 2. YAML Frontmatter & Markdown -> ProseMirror conversion
  const sampleMd = `---
title: Signal Processing
icon: "📡"
status: Published
---

# Signal Processing 1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d

Inline math $x(t) = \\sin(t)$ here.

$$
X(\\omega) = \\int_{-\\infty}^{\\infty} x(t)e^{-j\\omega t}\\,dt
$$

<details>
<summary>Derivation</summary>

Step inside toggle.

</details>

\`\`\`python
def fft(x):
    return x
\`\`\`

- [x] Done item
- [ ] Open item

> ⚠️ Watch phase wrap

| Filter | Order |
| :--- | :---: |
| Butterworth | 4 |
`;

  const fm = parseFrontmatter(sampleMd);
  record(
    'YAML frontmatter parsed cleanly',
    fm.title === 'Signal Processing' &&
      fm.icon === '📡' &&
      !fm.body.includes('status: Published'),
    `title="${fm.title}", icon="${fm.icon}"`
  );

  const parsed = markdownToPageDoc(sampleMd, 'Fallback');
  const types = new Set((parsed.doc.content ?? []).map((n) => n.type));
  const expectedTypes = [
    'paragraph',
    'mathBlock',
    'toggleBlock',
    'codeBlock',
    'taskList',
    'calloutBlock',
    'table',
  ];
  const missingTypes = expectedTypes.filter((t) => !types.has(t));
  record(
    'Markdown -> TipTap blocks conversion',
    missingTypes.length === 0,
    missingTypes.length ? `missing: ${missingTypes.join(', ')}` : `types: ${Array.from(types).join(', ')}`
  );

  // 3. CSV -> TipTap Table
  const csvDoc = csvToProseMirrorDoc('Name,Role\nAlice,Lead\nBob,"Dev, QA"\n');
  const csvTable = csvDoc.content?.[0];
  record(
    'CSV -> TipTap table conversion',
    csvTable?.type === 'table' && (csvTable.content?.length ?? 0) === 3,
    `rows=${csvTable?.content?.length ?? 0}`
  );

  // 3b. CSV -> Structured Database auto-inference
  const dbFromCsv = csvToDatabaseData(
    'Task,Priority,Score,Done\nWrite spec,High,95,true\nBuild UI,Low,80,false\nTest app,High,90,true\n'
  );
  const propTypes = dbFromCsv.properties.map((p) => p.type);
  const csvDbOk =
    propTypes[0] === 'title' &&
    propTypes[1] === 'select' &&
    propTypes[2] === 'number' &&
    propTypes[3] === 'checkbox' &&
    dbFromCsv.rows.length === 3;
  record(
    'CSV -> Database auto-infer types (title/select/number/checkbox)',
    csvDbOk,
    `types=${propTypes.join(',')}, rows=${dbFromCsv.rows.length}`
  );

  // 4. Markdown Export Integrity Round-trip
  const exportedMd = serializePageToMarkdown({
    id: 'page_verify',
    title: parsed.title,
    icon: parsed.icon,
    cover: { type: 'none', value: '', focalY: 50 },
    content: parsed.doc,
    plainTextIndex: {
      title: parsed.title,
      headings: [],
      codeBlocks: [],
      mathFormulas: [],
      bodyText: '',
      fullText: '',
    },
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  });
  const exportOk =
    exportedMd.startsWith('---\ntitle: "Signal Processing"') &&
    exportedMd.includes('<details>\n<summary>Derivation</summary>') &&
    exportedMd.includes('```python') &&
    exportedMd.includes('$$') &&
    exportedMd.includes('$x(t) = \\sin(t)$') &&
    !exportedMd.includes('"type":"doc"');
  record(
    'Markdown export round-trip integrity',
    exportOk,
    exportOk ? 'frontmatter, <details>, math & python fence intact' : 'output mismatch'
  );

  // 5. Print CSS Sanity
  const cssPath = path.resolve('src/index.css');
  const cssText = fs.readFileSync(cssPath, 'utf-8');
  const printOk =
    cssText.includes('@media print') &&
    cssText.includes('@page') &&
    cssText.includes("html[data-theme='dark']") &&
    cssText.includes("html[data-theme='oled']") &&
    cssText.includes('break-inside: avoid') &&
    cssText.includes('break-after: avoid') &&
    cssText.includes('.no-print');
  record(
    'NotebookLM Print CSS sanity',
    printOk,
    printOk ? '@page, light override, pagination rules present' : 'missing print rules'
  );

  // 5b. Part 5B Unit: Safe Formula Engine (arithmetic, if(), prop(), helpers, unsafe rejection)
  const scopeValues: Record<string, string | number | boolean | null> = {
    Score: 95,
    Count: 0,
    Missing: null,
  };
  const scope = {
    getProperty: (name: string) =>
      Object.prototype.hasOwnProperty.call(scopeValues, name)
        ? scopeValues[name]
        : null,
  };
  const fArith = evaluateFormulaExpression('round((10 + 5 * 3) / 4, 2)', scope);
  const fIfProp = evaluateFormulaExpression(
    'concat("Grade: ", if(prop("Score") >= 90, "A", "B"))',
    scope
  );
  const fShortCircuit = evaluateFormulaExpression(
    'if(prop("Count") > 0, 100 / prop("Count"), 42)',
    scope
  );
  const fDateDiff = evaluateFormulaExpression(
    'dateBetween("2026-12-25", "2026-12-20", "days")',
    scope
  );
  const fEmpty = evaluateFormulaExpression('empty(prop("Missing"))', scope);
  const fDivZero = evaluateFormulaExpression('10 / 0', scope);

  const unsafePayloads = [
    'eval("1+1")',
    'Function("return 1")()',
    'window.alert(1)',
    'globalThis',
    'process.env',
    'constructor',
    '__proto__',
    'x = 5',
  ];
  const allUnsafeRejected = unsafePayloads.every(
    (expr) => !evaluateFormulaExpression(expr, scope).ok
  );

  const formulaSrc = fs.readFileSync(
    path.resolve('src/database/formulaEngine.ts'),
    'utf-8'
  );
  // Strip comments before checking that no dynamic code execution calls exist
  const formulaCodeOnly = formulaSrc
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  const noDynamicEvalInSource =
    !/\beval\s*\(/.test(formulaCodeOnly) &&
    !/new\s+Function\s*\(/.test(formulaCodeOnly);

  const formulaOk =
    fArith.ok &&
    fArith.value === 6.25 &&
    fIfProp.ok &&
    fIfProp.value === 'Grade: A' &&
    fShortCircuit.ok &&
    fShortCircuit.value === 42 &&
    fDateDiff.ok &&
    fDateDiff.value === 5 &&
    fEmpty.ok &&
    fEmpty.value === true &&
    !fDivZero.ok &&
    allUnsafeRejected &&
    noDynamicEvalInSource;

  record(
    'Part 5B: safe AST formula engine & unsafe expression rejection',
    formulaOk,
    `arith=${fArith.ok ? fArith.value : 'err'}, ifProp="${fIfProp.ok ? fIfProp.value : 'err'}", unsafeRejected=${allUnsafeRejected}, noEvalInSrc=${noDynamicEvalInSource}`
  );

  // 5c. Part 5B Unit: Two-way Relation Sync + Rollups + Formula-over-Rollup
  const projectsDb: DatabaseData = {
    properties: [
      { id: 'p_title', name: 'Project', type: 'title' },
      {
        id: 'p_tasks',
        name: 'Tasks',
        type: 'relation',
        relationConfig: { targetPageId: 'db_tasks', twoWay: true },
      },
      {
        id: 'p_total',
        name: 'Total Score',
        type: 'rollup',
        rollupConfig: {
          relationPropertyId: 'p_tasks',
          targetPropertyId: 't_score',
          aggregation: 'sum',
        },
      },
      {
        id: 'p_pct',
        name: 'Completion',
        type: 'rollup',
        rollupConfig: {
          relationPropertyId: 'p_tasks',
          targetPropertyId: 't_done',
          aggregation: 'percent_checked',
        },
      },
      {
        id: 'p_health',
        name: 'Health',
        type: 'formula',
        formulaExpression: 'if(prop("Total Score") >= 150, "On Track", "Behind")',
      },
    ],
    rows: [
      {
        id: 'proj_1',
        values: { p_title: 'NoteForge Overhaul', p_tasks: [] },
        createdAt: '2026-12-22T00:00:00.000Z',
        updatedAt: '2026-12-22T00:00:00.000Z',
      },
    ],
    views: [],
    activeViewId: '',
  };

  const tasksDb: DatabaseData = {
    properties: [
      { id: 't_title', name: 'Task', type: 'title' },
      { id: 't_score', name: 'Score', type: 'number' },
      { id: 't_done', name: 'Done', type: 'checkbox' },
    ],
    rows: [
      {
        id: 'task_1',
        values: { t_title: 'Relations', t_score: 80, t_done: true },
        createdAt: '2026-12-22T00:00:00.000Z',
        updatedAt: '2026-12-22T00:00:00.000Z',
      },
      {
        id: 'task_2',
        values: { t_title: 'Formulas', t_score: 100, t_done: false },
        createdAt: '2026-12-22T00:00:00.000Z',
        updatedAt: '2026-12-22T00:00:00.000Z',
      },
    ],
    views: [],
    activeViewId: '',
  };

  const ensured = ensureTwoWayReciprocalProperty({
    sourcePageId: 'db_projects',
    sourceTitle: 'Projects',
    sourceDb: projectsDb,
    relationPropertyId: 'p_tasks',
    targetPageId: 'db_tasks',
    targetDb: tasksDb,
  });

  const relProp = ensured.updatedSourceDb.properties.find(
    (p) => p.id === 'p_tasks'
  )!;
  const linked = applyRelationCellChange({
    sourcePageId: 'db_projects',
    sourceDb: ensured.updatedSourceDb,
    rowId: 'proj_1',
    relationProp: relProp,
    nextLinkedRowIds: ['task_1', 'task_2'],
    targetDb: ensured.updatedTargetDb,
  });

  const finalProjectsDb = linked.updatedSourceDb;
  const finalTasksDb = linked.updatedTargetDb!;
  const recipId = ensured.reciprocalPropertyId;
  const twoWayMirrored =
    Array.isArray(finalTasksDb.rows[0].values[recipId]) &&
    (finalTasksDb.rows[0].values[recipId] as string[]).includes('proj_1') &&
    Array.isArray(finalTasksDb.rows[1].values[recipId]) &&
    (finalTasksDb.rows[1].values[recipId] as string[]).includes('proj_1');

  const mockRegistry = new Map<string, DatabaseRegistryEntry>([
    [
      'db_tasks',
      {
        pageId: 'db_tasks',
        title: 'Tasks',
        icon: '',
        database: finalTasksDb,
      },
    ],
  ]);

  const projRow = finalProjectsDb.rows[0];
  const rollupSum = computeRollupValue({
    row: projRow,
    rollupProp: finalProjectsDb.properties.find((p) => p.id === 'p_total')!,
    currentPageId: 'db_projects',
    currentDb: finalProjectsDb,
    registry: mockRegistry,
  });
  const rollupPct = computeRollupValue({
    row: projRow,
    rollupProp: finalProjectsDb.properties.find((p) => p.id === 'p_pct')!,
    currentPageId: 'db_projects',
    currentDb: finalProjectsDb,
    registry: mockRegistry,
  });
  const healthFormula = evaluateRowFormula({
    row: projRow,
    formulaProp: finalProjectsDb.properties.find((p) => p.id === 'p_health')!,
    currentPageId: 'db_projects',
    currentDb: finalProjectsDb,
    registry: mockRegistry,
  });

  record(
    'Part 5B: two-way relation sync & rollup calculations',
    twoWayMirrored &&
      rollupSum === 180 &&
      rollupPct === 50 &&
      healthFormula.ok &&
      healthFormula.value === 'On Track',
    `twoWay=${twoWayMirrored}, sum=${rollupSum}, pct=${rollupPct}%, formula="${healthFormula.ok ? healthFormula.value : 'err'}"`
  );

  // 5d. Part 6 Unit: Offline PWA manifest, icons & service worker present in dist/
  const manifestPath = path.resolve('dist/manifest.webmanifest');
  const swPath = path.resolve('dist/sw.js');
  const icon192Path = path.resolve('dist/icons/icon-192.png');
  const icon512Path = path.resolve('dist/icons/icon-512.png');
  const iconSvgPath = path.resolve('dist/icons/icon.svg');
  let pwaOk = false;
  let pwaDetail = 'missing files';
  if (
    fs.existsSync(manifestPath) &&
    fs.existsSync(swPath) &&
    fs.existsSync(icon192Path) &&
    fs.existsSync(icon512Path) &&
    fs.existsSync(iconSvgPath)
  ) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as {
      name?: string;
      display?: string;
      icons?: unknown[];
    };
    const swText = fs.readFileSync(swPath, 'utf-8');
    pwaOk =
      manifest.name === 'NoteForge' &&
      manifest.display === 'standalone' &&
      Array.isArray(manifest.icons) &&
      manifest.icons.length >= 2 &&
      swText.includes('noteforge-shell-');
    pwaDetail = `name=${manifest.name}, display=${manifest.display}, icons=${manifest.icons?.length ?? 0}`;
  }
  record('Part 6: PWA manifest, PNG/SVG icons & service worker', pwaOk, pwaDetail);

  // 5e. Part 7 Unit: Flashcard extractor (toggles, H2 sections, Q:/A: pairs)
  const deck = extractFlashcardsFromDoc({
    type: 'doc',
    content: [
      {
        type: 'toggleBlock',
        attrs: { open: true },
        content: [
          { type: 'toggleSummary', content: [{ type: 'text', text: 'What is Big-O?' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Asymptotic upper bound.' }] },
        ],
      },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Nyquist Theorem' }],
      },
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Sample at least 2x highest frequency.' }],
      },
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'Q: What is HTTP 404?' }],
      },
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'A: Resource not found.' }],
      },
    ],
  });
  const fcOk =
    deck.length === 3 &&
    deck.some((c) => c.source === 'toggle' && c.front.includes('Big-O')) &&
    deck.some((c) => c.source === 'heading' && c.front.includes('Nyquist')) &&
    deck.some((c) => c.source === 'qa' && c.back.includes('not found'));
  record(
    'Part 7: flashcard parser (toggle + H2 + Q:/A:)',
    fcOk,
    `cards=${deck.length}, sources=${deck.map((c) => c.source).join(',')}`
  );
}

async function runBrowserE2E(
  zipPath: string,
  nestedZipPath: string,
  htmlZipPath: string
): Promise<void> {
  const distDir = path.resolve('dist');
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    record('Browser E2E (dist/ build exists)', false, 'Run npm run build first');
    return;
  }

  const executablePath = detectChromiumExecutable();
  if (!executablePath) {
    record('Browser E2E (Chrome/Edge detected)', false, 'No system Chromium executable found');
    return;
  }

  const { server, url } = await startStaticServer(distDir);
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        const locUrl = msg.location()?.url || '';
        // Ignore expected static-mode 404 probe for /api/health
        if (locUrl.includes('/api/health') || text.includes('/api/health')) {
          return;
        }
        consoleErrors.push(`${text} (${locUrl})`);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ProseMirror', { timeout: 10000 });

    // 6. Test Notion .zip Import via UI (IndexedDB mode)
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    const fileInput = page.locator('input[type="file"][accept*=".zip"]');
    await fileInput.setInputFiles(zipPath);
    try {
      await page.getByText(/Import complete/i).waitFor({ timeout: 8000 });
    } catch (err) {
      const modalText = await page.locator('body').innerText();
      console.error('IMPORT DEBUG body text:', modalText);
      console.error('IMPORT DEBUG consoleErrors:', consoleErrors);
      console.error('IMPORT DEBUG pageErrors:', pageErrors);
      throw err;
    }

    const summaryText = await page.locator('body').innerText();
    const importOk = summaryText.includes('3') && summaryText.includes('Pages');
    record(
      'E2E Notion .zip import via UI (IndexedDB)',
      importOk,
      importOk ? 'pages & assets imported via modal' : 'unexpected summary counts'
    );

    // Open imported parent page
    await page.getByRole('button', { name: 'Open imported page' }).click();
    await page.waitForTimeout(400);

    // Verify UUID stripped in sidebar & sub-page nested
    const sidebarText = await page.locator('aside').innerText();
    const uuidFree = !/[0-9a-f]{32}/i.test(sidebarText);
    const hasAlgorithms = sidebarText.includes('Algorithms');
    record(
      'E2E UUIDs stripped & tree populated',
      uuidFree && hasAlgorithms,
      `hasAlgorithms=${hasAlgorithms}, uuidFree=${uuidFree}`
    );

    // Verify toggle block & code block & blob image rendered
    const editorCheck = await page.evaluate(() => {
      const hasToggle = Boolean(document.querySelector('[data-toggle-block="true"]'));
      const hasCode = Boolean(document.querySelector('.noteforge-code-surface code'));
      const hasMath = Boolean(document.querySelector('.katex'));
      const hasTable = Boolean(document.querySelector('.ProseMirror table'));
      const img = document.querySelector('.noteforge-image-figure img') as HTMLImageElement | null;
      const imgSrc = img?.getAttribute('src') || '';
      return { hasToggle, hasCode, hasMath, hasTable, imgSrc };
    });

    record(
      'E2E imported blocks & asset relinking',
      editorCheck.hasToggle &&
        editorCheck.hasCode &&
        editorCheck.hasMath &&
        editorCheck.hasTable &&
        (editorCheck.imgSrc.startsWith('blob:') || editorCheck.imgSrc.startsWith('idb://')),
      `toggle=${editorCheck.hasToggle} code=${editorCheck.hasCode} math=${editorCheck.hasMath} table=${editorCheck.hasTable} img=${editorCheck.imgSrc.slice(0, 12)}`
    );

    // 7. Print route check (?print=<pageId>)
    const currentUrl = new URL(page.url());
    const activePageId = currentUrl.searchParams.get('page');
    if (activePageId) {
      await page.goto(`${url}/?print=${encodeURIComponent(activePageId)}`, {
        waitUntil: 'networkidle',
      });
      await page.waitForSelector('body[data-print-ready="true"]', { timeout: 10000 });
      const printState = await page.evaluate(() => {
        const theme = document.documentElement.getAttribute('data-theme');
        const bg = window.getComputedStyle(document.body).backgroundColor;
        const hasSidebar = Boolean(document.querySelector('aside'));
        const hasHandle = Boolean(document.querySelector('[title*="Drag to move"]'));
        return { theme, bg, hasSidebar, hasHandle };
      });
      record(
        'E2E print route light theme & clean chrome',
        printState.theme === 'light' && !printState.hasSidebar && !printState.hasHandle,
        `theme=${printState.theme}, bg=${printState.bg}, sidebar=${printState.hasSidebar}`
      );
    } else {
      record('E2E print route light theme & clean chrome', false, 'no active page ID in URL');
    }

    // 8. Part 1 & Part 2 Regression Sanity (Slash Menu + Progressive Ctrl+A)
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ProseMirror', { timeout: 10000 });
    // Create a fresh blank page for clean typing test
    await page.getByLabel('Create new top-level page').click();
    await page.waitForTimeout(300);

    const editorEl = page.locator('.ProseMirror').first();
    await editorEl.click();
    await page.keyboard.type('First block text');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Second block text');
    await page.keyboard.press('Control+a');
    await page.waitForTimeout(100);
    const firstSelection = await page.evaluate(() => window.getSelection()?.toString() || '');

    await page.keyboard.press('Control+a');
    await page.waitForTimeout(100);
    const secondSelection = await page.evaluate(() => window.getSelection()?.toString() || '');

    record(
      'E2E progressive Ctrl+A (block -> document)',
      firstSelection === 'Second block text' &&
        secondSelection.includes('First block text') &&
        secondSelection.includes('Second block text'),
      `1st="${firstSelection}", 2ndLen=${secondSelection.length}`
    );

    // Slash menu sanity
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/');
    await page.waitForTimeout(150);
    const slashVisible = await page.getByText('Table of Contents').isVisible().catch(() => false);
    record('E2E slash menu opens cleanly', slashVisible, slashVisible ? 'menu visible' : 'not visible');

    // 6b. Regression: 2-level nested zip unwrapping (with .DS_Store & __MACOSX)
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await page.locator('input[type="file"][accept*=".zip"]').setInputFiles(nestedZipPath);
    await page.getByText(/Import complete/i).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForTimeout(250);
    const sidebarAfterNested = await page.locator('aside').innerText();
    const nestedOk = sidebarAfterNested.includes('Nested Note');
    record(
      'E2E nested 2-level .zip unwrap',
      nestedOk,
      nestedOk ? 'Nested Note found in sidebar' : 'Nested Note missing'
    );

    // 6c. Regression: HTML-only Notion export shows warning & Done closes modal
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await page.locator('input[type="file"][accept*=".zip"]').setInputFiles(htmlZipPath);
    await page.getByText(/Import complete/i).waitFor({ timeout: 10000 });
    const warnVisible = await page.getByText(/Markdown & CSV/i).isVisible().catch(() => false);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.waitForTimeout(200);
    const modalClosed = !(await page.getByText(/Import from Notion \/ Files/i).isVisible().catch(() => false));
    record(
      'E2E HTML export warning & Done button closes modal',
      warnVisible && modalClosed,
      `warnVisible=${warnVisible}, modalClosed=${modalClosed}`
    );

    // 6d. Regression: Cover picker popover floats above page title & editor
    await page.getByRole('button', { name: 'Add cover' }).click();
    await page.waitForTimeout(200);
    const coverBanner = page.locator('.group\\/cover').first();
    await coverBanner.hover();
    await page.getByRole('button', { name: 'Change cover' }).click();
    await page.waitForTimeout(150);
    const coverPopoverCheck = await page.evaluate(() => {
      const uploadBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Upload image')
      );
      if (!uploadBtn) return { visible: false, onTop: false };
      const rect = uploadBtn.getBoundingClientRect();
      const topEl = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      const onTop = Boolean(topEl && (topEl === uploadBtn || uploadBtn.contains(topEl)));
      return { visible: rect.width > 0 && rect.height > 0, onTop };
    });
    record(
      'E2E cover picker popover floats above page body',
      coverPopoverCheck.visible && coverPopoverCheck.onTop,
      `visible=${coverPopoverCheck.visible}, onTop=${coverPopoverCheck.onTop}`
    );
    await page.getByRole('button', { name: 'Remove' }).click();
    await page.waitForTimeout(100);

    // 7a. Part 4 E2E: Create page from built-in template
    await page.getByRole('button', { name: 'Templates', exact: true }).click();
    await page.getByText('Lecture Notes').first().waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: 'Use template' }).first().click();
    await page.waitForTimeout(400);
    const tplOk = await page.evaluate(() => {
      const hasMath = Boolean(document.querySelector('.katex'));
      const hasCode = Boolean(document.querySelector('.noteforge-code-surface'));
      return hasMath && hasCode;
    });
    record(
      'E2E Part 4: create page from template',
      tplOk,
      tplOk ? 'Lecture Notes rendered with math & code' : 'template blocks missing'
    );

    // 7b. Part 4 E2E: Backlinks detection (Algorithms links to Graphs)
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(150);
    await page.keyboard.type('Graphs');
    await page.waitForTimeout(250);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    const backlinkVisible = await page.getByText(/1 Backlink/i).isVisible().catch(() => false);
    record(
      'E2E Part 4: live backlink detection',
      backlinkVisible,
      backlinkVisible ? 'Graphs shows 1 Backlink from Algorithms' : 'backlink panel not found'
    );

    // 7c. Part 4 E2E: Comments drawer add & resolve
    await page.getByRole('button', { name: 'Comments', exact: true }).click();
    await page.getByPlaceholder('Add a comment...').fill('Review BFS complexity');
    await page.getByRole('button', { name: 'Comment', exact: true }).click();
    await page.waitForTimeout(200);
    const openCommentOk = await page.getByText('Open (1)').isVisible().catch(() => false);
    await page.locator('button[title="Resolve comment"]').first().click();
    await page.waitForTimeout(200);
    const resolvedCommentOk = await page.getByText('Resolved (1)').isVisible().catch(() => false);
    await page.locator('button[title="Close comments"]').click();
    record(
      'E2E Part 4: add & resolve page comment',
      openCommentOk && resolvedCommentOk,
      `open=${openCommentOk}, resolved=${resolvedCommentOk}`
    );

    // 7d. Part 4 E2E: Version history snapshot & restore
    const histEditor = page.locator('.ProseMirror').first();
    await histEditor.click();
    await page.keyboard.type(' Added extra note for history.');
    await page.waitForTimeout(700); // wait for 350ms debounced save + snapshot capture
    await page.getByRole('button', { name: 'Page settings', exact: true }).click();
    await page.getByRole('button', { name: 'Page history', exact: true }).click();
    await page.waitForTimeout(250);
    const restoreBtn = page.getByRole('button', { name: 'Restore this version' });
    const hasSnapshot = await restoreBtn.isVisible().catch(() => false);
    if (hasSnapshot) {
      await restoreBtn.click();
      await page.waitForTimeout(300);
    }
    await page.locator('button[title="Close history"]').click();
    record(
      'E2E Part 4: version history snapshot & restore',
      hasSnapshot,
      hasSnapshot ? 'snapshot captured & restored cleanly' : 'no snapshot found'
    );

    // 8. Part 5A E2E: Local Database (create, rows, filter, sort, Table/Board/List/Gallery, Side Peek)
    await page.getByLabel('Create new database').click();
    await page.waitForTimeout(350);

    // Edit row 1 title and add row 2
    const firstRowInput = page.locator('tbody tr').first().locator('input[type="text"]').first();
    await firstRowInput.fill('Task Alpha');
    await page.getByRole('button', { name: 'New', exact: true }).first().click();
    await page.waitForTimeout(150);
    const secondRowInput = page.locator('tbody tr').nth(1).locator('input[type="text"]').first();
    await secondRowInput.fill('Task Beta');
    await page.waitForTimeout(200);

    // Filter test: Name contains Alpha -> 1 row
    await page.getByRole('button', { name: /^Filter/i }).click();
    await page.getByRole('button', { name: 'Add filter rule' }).click();
    await page.getByPlaceholder('Value...').fill('Alpha');
    await page.waitForTimeout(150);
    const filteredCount = await page.locator('tbody tr').count();
    await page.getByRole('button', { name: 'Clear all' }).click();
    await page.getByRole('button', { name: /^Filter/i }).click();

    // Sort test: Name Descending -> Task Beta first
    await page.getByRole('button', { name: /^Sort/i }).click();
    await page.getByRole('button', { name: 'Add sort' }).click();
    await page.getByLabel('Sort direction').selectOption('desc');
    await page.waitForTimeout(150);
    const firstSortedVal = await page.locator('tbody tr').first().locator('input[type="text"]').first().inputValue();
    await page.getByRole('button', { name: 'Clear sorts' }).click();
    await page.getByRole('button', { name: /^Sort/i }).click();

    record(
      'E2E Part 5A: database filter & sort',
      filteredCount === 1 && firstSortedVal === 'Task Beta',
      `filteredCount=${filteredCount}, firstSorted="${firstSortedVal}"`
    );

    // Switch to Board view & move Task Alpha to Done via Side Peek + verify List & Gallery views
    await page.getByText('Board', { exact: true }).first().click();
    await page.waitForTimeout(200);
    const boardCols = await page.locator('[data-board-column]').count();

    // Open Task Alpha in Side Peek, change Status to Done, edit TipTap body
    await page.getByText('Task Alpha', { exact: true }).first().click();
    await page.waitForTimeout(250);
    const sidePeekVisible = await page.getByRole('button', { name: 'Open as full page' }).isVisible().catch(() => false);
    await page.locator('aside select[aria-label="Status"]').selectOption('Done');
    const sideEditor = page.locator('aside .ProseMirror').first();
    await sideEditor.click();
    await page.keyboard.type('Side peek body content');
    await page.waitForTimeout(200);
    await page.locator('button[title="Close side peek (Esc)"]').click();
    await page.waitForTimeout(200);

    const movedToDone = await page
      .locator('[data-board-column="Done"]')
      .getByText('Task Alpha')
      .isVisible()
      .catch(() => false);

    // Add List & Gallery views and verify they render rows
    await page.getByRole('button', { name: 'Add view' }).click();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await page.waitForTimeout(150);
    const listHasRow = await page.getByText('Task Beta').isVisible().catch(() => false);

    await page.getByRole('button', { name: 'Add view' }).click();
    await page.getByRole('button', { name: 'Gallery', exact: true }).click();
    await page.waitForTimeout(150);
    const galleryHasRow = await page.getByText('Task Alpha').isVisible().catch(() => false);

    record(
      'E2E Part 5A: Table/Board/List/Gallery views & Side Peek',
      boardCols >= 3 && sidePeekVisible && movedToDone && listHasRow && galleryHasRow,
      `boardCols=${boardCols}, sidePeek=${sidePeekVisible}, movedToDone=${movedToDone}, list=${listHasRow}, gallery=${galleryHasRow}`
    );

    // 9. Part 5B E2E: Calendar, Timeline, Chart views, Form submission & Linked Database (/linked-db)
    await page.getByRole('button', { name: 'Add view' }).click();
    await page.getByRole('button', { name: 'Calendar', exact: true }).click();
    await page.waitForTimeout(150);
    const calCells = await page.locator('[data-calendar-date]').count();

    await page.getByRole('button', { name: 'Add view' }).click();
    await page.getByRole('button', { name: 'Timeline', exact: true }).click();
    await page.waitForTimeout(150);
    await page.getByRole('button', { name: 'Month', exact: true }).click();
    await page.waitForTimeout(100);
    const timelineZoomOk = await page
      .locator('[data-timeline-view="true"][data-timeline-zoom="month"]')
      .isVisible()
      .catch(() => false);

    await page.getByRole('button', { name: 'Add view' }).click();
    await page.getByRole('button', { name: 'Chart', exact: true }).click();
    await page.waitForTimeout(150);
    await page.getByRole('button', { name: 'Pie', exact: true }).click();
    await page.waitForTimeout(100);
    const chartSvgOk = await page
      .locator('[data-chart-view="true"] svg[aria-label="Database pie chart"]')
      .isVisible()
      .catch(() => false);

    record(
      'E2E Part 5B: Calendar, Timeline & SVG Chart views',
      calCells === 42 && timelineZoomOk && chartSvgOk,
      `calCells=${calCells}, timelineMonth=${timelineZoomOk}, pieSvg=${chartSvgOk}`
    );

    // Form View submission -> creates row in database
    await page.getByRole('button', { name: 'Add view' }).click();
    await page.getByRole('button', { name: 'Form', exact: true }).click();
    await page.waitForTimeout(150);
    await page.getByPlaceholder('Enter name...').fill('Task Gamma via Form');
    await page.getByRole('button', { name: 'Submit', exact: true }).click();
    await page.waitForTimeout(200);
    const formSubmittedBanner = await page
      .getByText(/Response submitted/i)
      .isVisible()
      .catch(() => false);

    // Switch back to Table view and confirm row exists
    await page.getByText('Table', { exact: true }).first().click();
    await page.waitForTimeout(200);
    const tableValues = await page
      .locator('tbody tr input[type="text"]')
      .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));
    const formRowInTable = tableValues.includes('Task Gamma via Form');

    record(
      'E2E Part 5B: Form view submission creates database row',
      formSubmittedBanner && formRowInTable,
      `banner=${formSubmittedBanner}, rowInTable=${formRowInTable}`
    );

    // Linked Database (/linked-db) inside a regular TipTap page
    await page.getByLabel('Create new top-level page').click();
    await page.waitForTimeout(300);
    const regularEditor = page.locator('.ProseMirror').first();
    await regularEditor.click();
    await page.keyboard.type('/linked-db');
    await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    await page
      .locator('[data-linked-db-picker="true"] button')
      .filter({ hasText: 'Untitled Database' })
      .first()
      .click();
    await page.waitForTimeout(300);
    const linkedValues = await page
      .locator('[data-linked-db="true"] tbody tr input[type="text"]')
      .evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));
    const linkedDbOk = linkedValues.includes('Task Gamma via Form');

    record(
      'E2E Part 5B: Linked Database (/linked-db) embeds live rows',
      linkedDbOk,
      `linkedRows=${linkedValues.length}, hasFormRow=${linkedDbOk}`
    );

    // 10. Part 6 E2E: Body text search snippet, @today date chip, file card upload, Ctrl+Alt+T toggles, word count & spellcheck
    await page.getByLabel('Create new top-level page').click();
    await page.waitForTimeout(300);
    const p6Editor = page.locator('.ProseMirror').first();
    await p6Editor.click();
    await page.keyboard.type('UniqueQuantumBeacon body text note ');
    await page.waitForTimeout(100);

    // @today mention chip insertion
    await page.keyboard.type('@today');
    await page.waitForTimeout(180);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    const dateChipText = await page
      .locator('[data-date-mention="true"]')
      .first()
      .innerText()
      .catch(() => '');
    record(
      'E2E Part 6: @today inline date mention chip',
      dateChipText.toLowerCase().includes('today'),
      `chip="${dateChipText}"`
    );

    // Insert a toggle block via /toggle and verify Ctrl+Alt+T collapses & expands all toggles
    await page.keyboard.press('Enter');
    await page.keyboard.type('/toggle');
    await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    const toggleOpenBefore = await page
      .locator('[data-toggle-block="true"]')
      .first()
      .getAttribute('data-open');
    await page.keyboard.press('Control+Alt+t');
    await page.waitForTimeout(150);
    const toggleOpenAfterCollapse = await page
      .locator('[data-toggle-block="true"]')
      .first()
      .getAttribute('data-open');
    await page.keyboard.press('Control+Alt+t');
    await page.waitForTimeout(150);
    const toggleOpenAfterExpand = await page
      .locator('[data-toggle-block="true"]')
      .first()
      .getAttribute('data-open');
    record(
      'E2E Part 6: Ctrl+Alt+T expand/collapse all toggles',
      toggleOpenBefore === 'true' &&
        toggleOpenAfterCollapse === 'false' &&
        toggleOpenAfterExpand === 'true',
      `before=${toggleOpenBefore}, collapsed=${toggleOpenAfterCollapse}, expanded=${toggleOpenAfterExpand}`
    );

    // File attachment card upload & render via /file
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/file');
    await page.waitForTimeout(150);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const samplePdfPath = path.join(os.tmpdir(), `noteforge-sample-${Date.now()}.pdf`);
    fs.writeFileSync(samplePdfPath, '%PDF-1.4\n% NoteForge sample attachment\n');
    try {
      await page
        .locator('[data-file-attachment-empty="true"] input[type="file"]')
        .setInputFiles(samplePdfPath);
      await page
        .locator('[data-file-attachment="true"]')
        .first()
        .waitFor({ timeout: 8000 });
      const fileCardInfo = await page
        .locator('[data-file-attachment="true"]')
        .first()
        .evaluate((el) => ({
          ext: el.getAttribute('data-file-ext'),
          text: el.textContent || '',
        }));
      record(
        'E2E Part 6: file card upload & render (PDF preview button)',
        fileCardInfo.ext === 'PDF' && fileCardInfo.text.includes('Preview'),
        `ext=${fileCardInfo.ext}, hasPreview=${fileCardInfo.text.includes('Preview')}`
      );
    } finally {
      if (fs.existsSync(samplePdfPath)) fs.unlinkSync(samplePdfPath);
    }

    // Wait for debounced save, then test Global Full-Text Search body snippet + Title only filter
    await page.waitForTimeout(550);
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(250);
    await page.getByPlaceholder(/Search notes/i).fill('UniqueQuantumBeacon');
    await page.waitForTimeout(200);
    const markVisible = await page
      .locator('mark')
      .filter({ hasText: /UniqueQuantumBeacon/i })
      .first()
      .isVisible()
      .catch(() => false);
    await page.getByRole('button', { name: 'Title only' }).click();
    await page.waitForTimeout(150);
    const filteredOutByTitleOnly = !(await page
      .locator('[data-search-result]')
      .first()
      .isVisible()
      .catch(() => false));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    record(
      'E2E Part 6: full-text body search snippet & Title-only filter',
      markVisible && filteredOutByTitleOnly,
      `highlightSnippet=${markVisible}, titleOnlyFiltered=${filteredOutByTitleOnly}`
    );

    // Page stats (Words / Chars / Reading time) & Spellcheck toggle in PageSettingsMenu
    await page.getByRole('button', { name: 'Page settings', exact: true }).click();
    await page.waitForTimeout(150);
    const statsText = await page.locator('body').innerText();
    const hasStats =
      /Words:\s*\d+/.test(statsText) &&
      /Chars:\s*\d+/.test(statsText) &&
      /Reading time:/i.test(statsText);
    await page.getByRole('button', { name: 'Spellcheck' }).click();
    await page.waitForTimeout(150);
    const spellAttr = await page.locator('.ProseMirror').first().getAttribute('spellcheck');
    await page.keyboard.press('Escape');
    record(
      'E2E Part 6: page stats visible & spellcheck toggle',
      hasStats && spellAttr === 'false',
      `hasStats=${hasStats}, spellcheckAttr=${spellAttr}`
    );

    // 11. Part 7 E2E: Quick Find '>' command action (OLED theme + Focus timer), Flashcards modal & flip, Weekly Timetable + attendance
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(200);
    await page.getByPlaceholder(/Search notes/i).fill('>OLED');
    await page.waitForTimeout(150);
    await page.locator('[data-palette-command="theme-oled"]').click();
    await page.waitForTimeout(150);
    const oledTheme = await page.evaluate(() =>
      document.documentElement.getAttribute('data-theme')
    );

    await page.keyboard.press('Control+k');
    await page.waitForTimeout(200);
    await page.getByPlaceholder(/Search notes/i).fill('>25m');
    await page.waitForTimeout(150);
    await page.locator('[data-palette-command="focus-25"]').click();
    await page.waitForTimeout(200);
    const timerText = await page
      .locator('[data-focus-timer-pill="true"]')
      .innerText()
      .catch(() => '');
    record(
      'E2E Part 7: > command palette (OLED theme & 25m focus timer)',
      oledTheme === 'oled' && /\d{2}:\d{2}/.test(timerText),
      `theme=${oledTheme}, timer="${timerText.trim()}"`
    );

    // Flashcards modal from Algorithms page (contains a <details> toggle block)
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(200);
    await page.getByPlaceholder(/Search notes/i).fill('Algorithms');
    await page.waitForTimeout(200);
    await page.locator('[data-search-result]').first().click();
    await page.waitForTimeout(350);
    await page.getByRole('button', { name: 'Page settings', exact: true }).click();
    await page.waitForTimeout(150);
    await page.getByRole('button', { name: 'Study flashcards' }).click();
    await page.waitForTimeout(200);
    const fcModalVisible = await page
      .locator('[data-flashcards-modal="true"]')
      .isVisible()
      .catch(() => false);
    await page.keyboard.press('Space');
    await page.waitForTimeout(150);
    const fcFlipped = await page
      .locator('[data-flashcard-flipped="true"]')
      .isVisible()
      .catch(() => false);
    await page.keyboard.press('Escape');
    record(
      'E2E Part 7: Flashcards modal & Space 3D flip',
      fcModalVisible && fcFlipped,
      `visible=${fcModalVisible}, flipped=${fcFlipped}`
    );

    // Weekly Timetable: open from sidebar, add class slot, log Present attendance -> 100%
    await page.getByRole('button', { name: 'Timetable', exact: true }).click();
    await page.waitForTimeout(250);
    await page.getByRole('button', { name: 'Add class', exact: true }).click();
    await page.waitForTimeout(150);
    await page.getByPlaceholder(/Signals & Systems/i).fill('Signals & Systems');
    await page.getByPlaceholder('Room 302').fill('Room 204');
    await page.locator('form button[type="submit"]').click();
    await page.waitForTimeout(200);
    const slotVisible = await page
      .locator('[data-timetable-slot="Signals & Systems"]')
      .isVisible()
      .catch(() => false);
    await page.locator('button[title="Mark Signals & Systems Present"]').click();
    await page.waitForTimeout(150);
    const pctText = await page
      .locator('[data-attendance-pct="Signals & Systems"]')
      .innerText()
      .catch(() => '');
    record(
      'E2E Part 7: Weekly Timetable add class & attendance tracker',
      slotVisible && pctText.trim() === '100%',
      `slotVisible=${slotVisible}, attendance="${pctText.trim()}"`
    );

    // Zero runtime errors
    record(
      'E2E zero console/page errors',
      consoleErrors.length === 0 && pageErrors.length === 0,
      consoleErrors.length || pageErrors.length
        ? `console=${consoleErrors.length}, page=${pageErrors.length}\n  ${[...consoleErrors, ...pageErrors].join('\n  ')}`
        : 'clean'
    );
  } finally {
    await browser.close();
    server.close();
  }
}

async function main(): Promise<void> {
  console.log('\nNoteForge Automated Verification Suite\n' + '='.repeat(40));
  const { zipPath } = await createMockNotionZip();
  const nestedZipPath = await createNestedNotionZip();
  const htmlZipPath = await createHtmlOnlyZip();
  try {
    await runUnitChecks();
    await runBrowserE2E(zipPath, nestedZipPath, htmlZipPath);
  } finally {
    for (const p of [zipPath, nestedZipPath, htmlZipPath]) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
  }

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;
  console.log('\n' + '='.repeat(40));
  console.log(`Summary: ${passed}/${results.length} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

void main().catch((err) => {
  console.error('Verification suite crashed:', err);
  process.exit(1);
});
