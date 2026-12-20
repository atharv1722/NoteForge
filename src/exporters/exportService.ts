import JSZip from 'jszip';
import type { ProseMirrorNode, TreeNodeMeta } from '../../shared/types';
import { serializePageToMarkdown } from '../../shared/markdownSerializer';
import { storage } from '../storage';

function sanitizeFilename(raw: string, fallback = 'Untitled'): string {
  const cleaned = raw
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  return cleaned.slice(0, 80) || fallback;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function collectAssetUrls(node: ProseMirrorNode | undefined, out: Set<string>): void {
  if (!node) return;
  if (node.type === 'imageBlock' && typeof node.attrs?.src === 'string' && node.attrs.src) {
    out.add(node.attrs.src);
  }
  if (node.type === 'fileAttachment' && typeof node.attrs?.url === 'string' && node.attrs.url) {
    out.add(node.attrs.url);
  }
  if (node.type === 'embedBlock' && typeof node.attrs?.url === 'string' && node.attrs.url.startsWith('idb://')) {
    out.add(node.attrs.url);
  }
  if (node.content) {
    for (const child of node.content) {
      collectAssetUrls(child, out);
    }
  }
}

function collectSubtreeNodes(
  rootId: string,
  allNodes: TreeNodeMeta[]
): Array<{ node: TreeNodeMeta; folderPath: string }> {
  const active = allNodes.filter((n) => !n.isTrashed);
  const byId = new Map(active.map((n) => [n.id, n]));
  const root = byId.get(rootId);
  if (!root) return [];

  const result: Array<{ node: TreeNodeMeta; folderPath: string }> = [];
  const visit = (node: TreeNodeMeta, folderPath: string) => {
    result.push({ node, folderPath });
    const kids = active
      .filter((n) => n.parentId === node.id)
      .sort((a, b) => a.order - b.order);
    if (kids.length > 0) {
      const nextFolder = folderPath
        ? `${folderPath}/${sanitizeFilename(node.title)}`
        : sanitizeFilename(node.title);
      for (const kid of kids) {
        visit(kid, nextFolder);
      }
    }
  };
  visit(root, '');
  return result;
}

/**
 * Exports a single page as clean NotebookLM-ready Markdown with YAML frontmatter.
 */
export async function exportPageAsCleanMarkdown(pageId: string): Promise<void> {
  const [page, tree] = await Promise.all([storage.getPage(pageId), storage.getTree()]);
  const md = serializePageToMarkdown(page, tree.nodes, {
    includeFrontmatter: true,
  });
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeFilename(page.title)}.md`);
}

/**
 * Exports a page and all descendant sub-pages as a clean `.zip` bundle
 * containing `.md` files (preserving folder hierarchy) and all referenced binary assets.
 */
export async function exportPageTreeAsZip(
  rootPageId: string
): Promise<{ pageCount: number; assetCount: number }> {
  const tree = await storage.getTree();
  const entries = collectSubtreeNodes(rootPageId, tree.nodes);
  if (entries.length === 0) {
    throw new Error('Page not found for export');
  }

  const zip = new JSZip();
  const assetsFolder = zip.folder('assets');
  const seenAssetUrls = new Set<string>();
  const assetUrlMap = new Map<string, string>();
  const usedPaths = new Set<string>();

  let assetCount = 0;
  const loadedPages = [];

  for (const entry of entries) {
    const page = await storage.getPage(entry.node.id);
    loadedPages.push({ entry, page });
    collectAssetUrls(page.content, seenAssetUrls);
  }

  // Bundle referenced binary assets from either Local Disk or IndexedDB
  for (const rawUrl of seenAssetUrls) {
    if (/^https?:\/\//i.test(rawUrl)) continue;
    const blob = await storage.readAsset(rawUrl);
    if (!blob) continue;

    const cleanName = sanitizeFilename(
      rawUrl.replace(/^idb:\/\//, '').split('/').pop() || `asset-${assetCount + 1}`,
      `asset-${assetCount + 1}`
    );
    assetsFolder?.file(cleanName, blob);
    assetUrlMap.set(rawUrl, `./assets/${cleanName}`);
    assetCount++;
  }

  // Write each page as a clean .md file
  for (const { entry, page } of loadedPages) {
    const baseName = sanitizeFilename(page.title);
    const depth = entry.folderPath ? entry.folderPath.split('/').length : 0;
    const assetPrefix = depth > 0 ? '../'.repeat(depth) : './';
    const relativeAssetMap = new Map<string, string>();
    for (const [orig, rel] of assetUrlMap.entries()) {
      relativeAssetMap.set(orig, rel.replace(/^\.\//, assetPrefix));
    }

    let mdPath = entry.folderPath
      ? `${entry.folderPath}/${baseName}.md`
      : `${baseName}.md`;
    let suffix = 2;
    while (usedPaths.has(mdPath.toLowerCase())) {
      mdPath = entry.folderPath
        ? `${entry.folderPath}/${baseName} (${suffix}).md`
        : `${baseName} (${suffix}).md`;
      suffix++;
    }
    usedPaths.add(mdPath.toLowerCase());

    const md = serializePageToMarkdown(page, tree.nodes, {
      includeFrontmatter: true,
      assetUrlMap: relativeAssetMap,
    });
    zip.file(mdPath, md);
  }

  const rootTitle = sanitizeFilename(loadedPages[0].page.title);
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, `${rootTitle} — NoteForge Export.zip`);

  return { pageCount: loadedPages.length, assetCount };
}
