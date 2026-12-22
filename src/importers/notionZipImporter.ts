import JSZip from 'jszip';
import type {
  AssetUploadResponse,
  ProseMirrorNode,
} from '../../shared/types';
import { storage } from '../storage';
import {
  csvToProseMirrorDoc,
  markdownToPageDoc,
  stripNotionUuid,
} from './markdownToProseMirror';
import { csvToDatabaseData } from './csvToDatabase';

export interface ImportProgress {
  stage: 'reading' | 'assets' | 'pages' | 'links' | 'done';
  message: string;
  current: number;
  total: number;
}

export interface ImportSummary {
  pagesImported: number;
  assetsUploaded: number;
  linksRewritten: number;
  rootPageIds: string[];
  warnings: string[];
  elapsedMs: number;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
const ASSET_EXT_RE =
  /\.(png|jpe?g|gif|webp|svg|bmp|avif|pdf|zip|docx?|xlsx?|pptx?|txt|m|c|cpp|h|py|json)$/i;

function guessMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    bmp: 'image/bmp',
    avif: 'image/avif',
    pdf: 'application/pdf',
    txt: 'text/plain',
    csv: 'text/csv',
    json: 'application/json',
    md: 'text/markdown',
    zip: 'application/zip',
  };
  return map[ext] ?? 'application/octet-stream';
}

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function normalizeRelPath(baseDir: string, rawHref: string): string {
  const cleanHref = safeDecode(rawHref.split('#')[0].split('?')[0]).replace(/\\/g, '/');
  if (cleanHref.startsWith('/')) {
    return cleanHref.slice(1);
  }
  const baseParts = baseDir ? baseDir.split('/').filter(Boolean) : [];
  const relParts = cleanHref.split('/').filter(Boolean);
  const stack = [...baseParts];
  for (const part of relParts) {
    if (part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

function getDirName(path: string): string {
  const parts = path.split('/').filter(Boolean);
  parts.pop();
  return parts.join('/');
}

function getBaseName(path: string): string {
  const parts = path.split('/').filter(Boolean);
  return parts[parts.length - 1] ?? path;
}

interface FlattenedZipEntry {
  path: string;
  entry: JSZip.JSZipObject;
}

function isIgnoredZipPath(rawPath: string): boolean {
  const norm = rawPath.replace(/\\/g, '/');
  if (norm.includes('__MACOSX/')) return true;
  const base = getBaseName(norm);
  if (!base || base === '.DS_Store' || base.startsWith('._') || base.startsWith('.')) {
    return true;
  }
  return false;
}

/**
 * Recursively unwraps nested Notion `.zip` archives (e.g. `ExportBlock-*.zip` or
 * multi-level `*.zip` inside the uploaded zip) up to `maxDepth` levels deep.
 */
async function collectZipFilesRecursively(
  source: File | Blob | ArrayBuffer,
  prefix = '',
  depth = 0,
  maxDepth = 3
): Promise<FlattenedZipEntry[]> {
  const zip = await JSZip.loadAsync(source);
  const collected: FlattenedZipEntry[] = [];
  const entries = Object.values(zip.files).filter(
    (f) => !f.dir && !isIgnoredZipPath(f.name)
  );

  for (const entry of entries) {
    const normName = entry.name.replace(/\\/g, '/').replace(/^\/+/, '');
    const fullPath = prefix ? `${prefix}/${normName}` : normName;

    if (/\.zip$/i.test(normName) && depth < maxDepth) {
      try {
        const innerBuffer = await entry.async('arraybuffer');
        const innerDir = getDirName(fullPath);
        const unwrapped = await collectZipFilesRecursively(
          innerBuffer,
          innerDir,
          depth + 1,
          maxDepth
        );
        collected.push(...unwrapped);
        continue;
      } catch {
        // Corrupt or non-zip file — fall through and treat as a normal asset
      }
    }

    collected.push({ path: fullPath, entry });
  }

  return collected;
}

function rewriteInternalLinksInAst(
  node: ProseMirrorNode,
  currentDir: string,
  pageByPath: Map<string, { pageId: string; title: string }>,
  pageByTitle: Map<string, { pageId: string; title: string }>
): { node: ProseMirrorNode; count: number } {
  let count = 0;

  const transformNode = (n: ProseMirrorNode): ProseMirrorNode[] => {
    if (n.type === 'text' && n.marks?.some((m) => m.type === 'link')) {
      const linkMark = n.marks.find((m) => m.type === 'link');
      const href = String(linkMark?.attrs?.href ?? '');
      if (href.startsWith('noteforge-import://')) {
        const rawTarget = href.slice('noteforge-import://'.length);
        const normalized = normalizeRelPath(currentDir, rawTarget);
        const baseName = getBaseName(normalized);
        const cleanTitle = stripNotionUuid(baseName).toLowerCase();

        const target =
          pageByPath.get(normalized.toLowerCase()) ??
          pageByPath.get(safeDecode(rawTarget).toLowerCase()) ??
          pageByTitle.get(cleanTitle);

        if (target) {
          count++;
          return [
            {
              type: 'pageLink',
              attrs: {
                pageId: target.pageId,
                fallbackTitle: target.title || n.text || 'Untitled',
              },
            },
          ];
        }

        // Unresolved relative link: strip fake scheme cleanly
        const restMarks = n.marks.filter((m) => m.type !== 'link');
        return [
          {
            type: 'text',
            text: n.text ?? '',
            ...(restMarks.length > 0 ? { marks: restMarks } : {}),
          },
        ];
      }
    }

    if (!n.content || n.content.length === 0) return [n];

    const nextContent: ProseMirrorNode[] = [];
    for (const child of n.content) {
      nextContent.push(...transformNode(child));
    }
    return [{ ...n, content: nextContent }];
  };

  const transformed = transformNode(node)[0] ?? node;
  return { node: transformed, count };
}

export async function importSingleMarkdownFile(
  file: File,
  parentId: string | null = null,
  onProgress?: (p: ImportProgress) => void
): Promise<ImportSummary> {
  const started = performance.now();
  onProgress?.({ stage: 'reading', message: `Reading ${file.name}...`, current: 0, total: 1 });
  const text = await file.text();
  const fallbackTitle = stripNotionUuid(file.name);
  const { title, icon, doc } = markdownToPageDoc(text, fallbackTitle);

  onProgress?.({ stage: 'pages', message: `Creating "${title}"...`, current: 1, total: 1 });
  const { page } = await storage.createPage({
    parentId,
    title,
    icon,
    content: doc,
  });

  onProgress?.({ stage: 'done', message: 'Import complete', current: 1, total: 1 });
  return {
    pagesImported: 1,
    assetsUploaded: 0,
    linksRewritten: 0,
    rootPageIds: [page.id],
    warnings: [],
    elapsedMs: Math.round(performance.now() - started),
  };
}

export async function importSingleCsvFile(
  file: File,
  parentId: string | null = null,
  onProgress?: (p: ImportProgress) => void,
  csvMode: 'database' | 'table' = 'database'
): Promise<ImportSummary> {
  const started = performance.now();
  onProgress?.({ stage: 'reading', message: `Reading ${file.name}...`, current: 0, total: 1 });
  const text = await file.text();
  const title = stripNotionUuid(file.name);

  if (csvMode === 'database') {
    const database = csvToDatabaseData(text);
    onProgress?.({ stage: 'pages', message: `Creating database "${title}"...`, current: 1, total: 1 });
    const { page } = await storage.createPage({
      parentId,
      pageType: 'database',
      title,
      icon: 'eng:database:blue',
      database,
    });
    onProgress?.({ stage: 'done', message: 'Import complete', current: 1, total: 1 });
    return {
      pagesImported: 1,
      assetsUploaded: 0,
      linksRewritten: 0,
      rootPageIds: [page.id],
      warnings: [],
      elapsedMs: Math.round(performance.now() - started),
    };
  }

  const doc = csvToProseMirrorDoc(text);
  onProgress?.({ stage: 'pages', message: `Creating table "${title}"...`, current: 1, total: 1 });
  const { page } = await storage.createPage({
    parentId,
    title,
    content: doc,
  });

  onProgress?.({ stage: 'done', message: 'Import complete', current: 1, total: 1 });
  return {
    pagesImported: 1,
    assetsUploaded: 0,
    linksRewritten: 0,
    rootPageIds: [page.id],
    warnings: [],
    elapsedMs: Math.round(performance.now() - started),
  };
}

/**
 * Full Notion `.zip` importer supporting:
 * - Nested folder & sub-page hierarchy (matching sibling `Foo <uuid>.md` + `Foo <uuid>/`)
 * - UUID stripping from titles and folder names
 * - Asset extraction & upload via `StorageAdapter.uploadAsset()`
 * - Internal `.md` cross-link rewriting into NoteForge `pageLink` chips
 */
export async function importNotionZipFile(
  file: File,
  rootParentId: string | null = null,
  onProgress?: (p: ImportProgress) => void
): Promise<ImportSummary> {
  const started = performance.now();
  const warnings: string[] = [];

  onProgress?.({ stage: 'reading', message: `Opening ${file.name}...`, current: 0, total: 1 });
  const allFiles = await collectZipFilesRecursively(file, '', 0, 3);

  const mdAndCsvFiles = allFiles.filter((f) => /\.(md|markdown|csv)$/i.test(f.path));
  const htmlFiles = allFiles.filter((f) => /\.(html|htm)$/i.test(f.path));
  const assetFiles = allFiles.filter(
    (f) =>
      ASSET_EXT_RE.test(f.path) &&
      !/\.(md|markdown|csv|html|htm|zip)$/i.test(f.path)
  );

  // Warn clearly if this looks like a Notion HTML export instead of Markdown & CSV
  if (mdAndCsvFiles.length === 0 && htmlFiles.length > 0) {
    warnings.push(
      `No .md or .csv pages found — detected ${htmlFiles.length} HTML file${htmlFiles.length === 1 ? '' : 's'}. If this is a Notion export, re-export using Format: Markdown & CSV rather than HTML.`
    );
  } else if (mdAndCsvFiles.length === 0 && assetFiles.length > 0) {
    warnings.push(
      'No .md or .csv pages found. If this is a Notion export, make sure you exported as Markdown & CSV rather than HTML.'
    );
  }

  // Pass 1: Upload all binary assets through StorageAdapter
  const assetByPath = new Map<string, AssetUploadResponse>();
  const assetByName = new Map<string, AssetUploadResponse>();
  let assetsUploaded = 0;

  for (let i = 0; i < assetFiles.length; i++) {
    const { path: entryPath, entry } = assetFiles[i];
    const baseName = getBaseName(entryPath);
    onProgress?.({
      stage: 'assets',
      message: `Uploading asset ${i + 1}/${assetFiles.length}: ${baseName}`,
      current: i + 1,
      total: Math.max(1, assetFiles.length),
    });

    try {
      const blob = await entry.async('blob');
      const mime = blob.type && blob.type !== 'application/octet-stream'
        ? blob.type
        : guessMimeType(baseName);
      const assetFile = new File([blob], baseName, { type: mime });
      const uploaded = await storage.uploadAsset(assetFile);

      assetByPath.set(entryPath.replace(/\\/g, '/').toLowerCase(), uploaded);
      assetByPath.set(safeDecode(entryPath).replace(/\\/g, '/').toLowerCase(), uploaded);
      assetByName.set(baseName.toLowerCase(), uploaded);
      assetByName.set(safeDecode(baseName).toLowerCase(), uploaded);
      assetsUploaded++;
    } catch (err) {
      warnings.push(
        `Failed to upload asset "${baseName}": ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // Pass 2: Sort pages shallow-first so parent pages exist before children
  const sortedDocs = [...mdAndCsvFiles].sort((a, b) => {
    const depthA = a.path.split('/').length;
    const depthB = b.path.split('/').length;
    if (depthA !== depthB) return depthA - depthB;
    return a.path.localeCompare(b.path);
  });

  // Track folder path -> parent pageId
  const folderPageIdMap = new Map<string, string>();
  const pageByPath = new Map<string, { pageId: string; title: string }>();
  const pageByTitle = new Map<string, { pageId: string; title: string }>();
  const importedPages: Array<{
    pageId: string;
    dir: string;
    title: string;
    doc: ProseMirrorNode;
    hadInternalLinks: boolean;
  }> = [];
  const rootPageIds: string[] = [];

  // Ensure intermediate folder pages exist if a zip has folders without a matching sibling .md
  const ensureFolderParent = async (dirPath: string): Promise<string | null> => {
    if (!dirPath) return rootParentId;
    const norm = dirPath.replace(/\\/g, '/');
    const existing = folderPageIdMap.get(norm);
    if (existing) return existing;

    const parentDir = getDirName(norm);
    const parentId = await ensureFolderParent(parentDir);
    const folderTitle = stripNotionUuid(getBaseName(norm));

    const { page } = await storage.createPage({
      parentId,
      title: folderTitle,
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
    });
    folderPageIdMap.set(norm, page.id);
    if (!parentDir) rootPageIds.push(page.id);
    return page.id;
  };

  for (let i = 0; i < sortedDocs.length; i++) {
    const { path: entryPath, entry } = sortedDocs[i];
    const normPath = entryPath.replace(/\\/g, '/');
    const dir = getDirName(normPath);
    const baseName = getBaseName(normPath);
    const isCsv = /\.csv$/i.test(baseName);
    const cleanStem = normPath.replace(/\.(md|markdown|csv)$/i, '');

    onProgress?.({
      stage: 'pages',
      message: `Importing page ${i + 1}/${sortedDocs.length}: ${stripNotionUuid(baseName)}`,
      current: i + 1,
      total: Math.max(1, sortedDocs.length),
    });

    const parentId = await ensureFolderParent(dir);
    let title = stripNotionUuid(baseName);
    let icon = '';
    let doc: ProseMirrorNode;
    let hadInternalLinks = false;

    if (isCsv) {
      const csvText = await entry.async('string');
      doc = csvToProseMirrorDoc(csvText);
    } else {
      const mdText = await entry.async('string');
      const parsed = markdownToPageDoc(mdText, title, {
        resolveAssetUrl: (rawHref) => {
          const normalized = normalizeRelPath(dir, rawHref).toLowerCase();
          const byNameKey = getBaseName(normalized).toLowerCase();
          const match =
            assetByPath.get(normalized) ??
            assetByPath.get(safeDecode(rawHref).replace(/\\/g, '/').toLowerCase()) ??
            assetByName.get(byNameKey);
          if (!match) {
            if (IMAGE_EXT_RE.test(rawHref)) {
              warnings.push(`Missing image asset referenced by "${title}": ${rawHref}`);
            }
            return null;
          }
          return {
            url: match.url,
            filename: match.originalName,
            size: match.size,
            mimeType: match.mimeType,
          };
        },
        onInternalLink: () => {
          hadInternalLinks = true;
        },
      });
      title = parsed.title;
      icon = parsed.icon;
      doc = parsed.doc;
    }

    const { page } = await storage.createPage({
      parentId,
      title,
      icon,
      content: doc,
    });

    // If a sibling folder shares this exact stem (Notion convention), register it as parent
    folderPageIdMap.set(cleanStem, page.id);
    pageByPath.set(normPath.toLowerCase(), { pageId: page.id, title });
    pageByPath.set(safeDecode(normPath).toLowerCase(), { pageId: page.id, title });
    pageByTitle.set(title.toLowerCase(), { pageId: page.id, title });
    if (parentId === rootParentId) {
      rootPageIds.push(page.id);
    }
    importedPages.push({
      pageId: page.id,
      dir,
      title,
      doc,
      hadInternalLinks,
    });
  }

  // Pass 3: Rewrite internal .md cross-links to NoteForge pageLink chips
  let linksRewritten = 0;
  const linkCandidates = importedPages.filter((p) => p.hadInternalLinks);
  for (let i = 0; i < linkCandidates.length; i++) {
    const p = linkCandidates[i];
    onProgress?.({
      stage: 'links',
      message: `Relinking page ${i + 1}/${linkCandidates.length}: ${p.title}`,
      current: i + 1,
      total: Math.max(1, linkCandidates.length),
    });

    const result = rewriteInternalLinksInAst(p.doc, p.dir, pageByPath, pageByTitle);
    if (result.count > 0) {
      linksRewritten += result.count;
      await storage.updatePage(p.pageId, { content: result.node });
    }
  }

  onProgress?.({
    stage: 'done',
    message: 'Import complete',
    current: sortedDocs.length,
    total: Math.max(1, sortedDocs.length),
  });

  return {
    pagesImported: importedPages.length,
    assetsUploaded,
    linksRewritten,
    rootPageIds,
    warnings,
    elapsedMs: Math.round(performance.now() - started),
  };
}

export async function importFileToNoteForge(
  file: File,
  parentId: string | null = null,
  onProgress?: (p: ImportProgress) => void,
  options?: { csvMode?: 'database' | 'table' }
): Promise<ImportSummary> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.zip')) {
    return importNotionZipFile(file, parentId, onProgress);
  }
  if (lower.endsWith('.csv')) {
    return importSingleCsvFile(file, parentId, onProgress, options?.csvMode ?? 'database');
  }
  if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt')) {
    return importSingleMarkdownFile(file, parentId, onProgress);
  }
  throw new Error('Unsupported file format. Please choose a .zip, .md, or .csv file.');
}
