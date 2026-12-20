import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  AssetUploadResponse,
  PageCover,
  PageDocument,
  ProseMirrorNode,
  SearchMatchCategory,
  SearchResultItem,
  TreeNodeMeta,
  WorkspaceSettings,
  WorkspaceTree,
} from '../shared/types.js';
import { extractPlainTextIndex } from '../shared/textExtractor.js';
import {
  atomicWriteFile,
  atomicWriteJson,
  enqueueFileOperation,
  readJsonFile,
} from './atomicFs.js';

export const WORKSPACE_DIR = path.resolve(process.cwd(), 'workspace_data');
export const TREE_FILE = path.join(WORKSPACE_DIR, 'tree.json');
export const SETTINGS_FILE = path.join(WORKSPACE_DIR, 'settings.json');
export const PAGES_DIR = path.join(WORKSPACE_DIR, 'pages');
export const ASSETS_DIR = path.join(WORKSPACE_DIR, 'assets');

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;

function assertValidPageId(pageId: string): void {
  if (!SAFE_ID_REGEX.test(pageId)) {
    throw new Error(`Invalid page identifier: ${pageId}`);
  }
}

export function generatePageId(): string {
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(4).toString('hex');
  return `page_${ts}_${rand}`;
}

async function createInitialBlankWorkspace(): Promise<void> {
  const now = new Date().toISOString();
  const id = generatePageId();
  const emptyCover: PageCover = { type: 'none', value: '', focalY: 50 };
  const emptyContent: ProseMirrorNode = {
    type: 'doc',
    content: [{ type: 'paragraph' }],
  };

  const node: TreeNodeMeta = {
    id,
    parentId: null,
    title: '',
    icon: '',
    cover: emptyCover,
    order: 0,
    createdAt: now,
    updatedAt: now,
    isTrashed: false,
    trashedAt: null,
  };

  const doc: PageDocument = {
    id,
    title: '',
    icon: '',
    cover: emptyCover,
    content: emptyContent,
    plainTextIndex: extractPlainTextIndex('', emptyContent, [node]),
    createdAt: now,
    updatedAt: now,
  };

  await atomicWriteJson(path.join(PAGES_DIR, `${id}.json`), doc);
  await atomicWriteJson(TREE_FILE, {
    version: 1,
    updatedAt: now,
    nodes: [node],
  } satisfies WorkspaceTree);
}

export async function initializeWorkspaceStorage(): Promise<void> {
  await fs.mkdir(WORKSPACE_DIR, { recursive: true });
  await fs.mkdir(PAGES_DIR, { recursive: true });
  await fs.mkdir(ASSETS_DIR, { recursive: true });

  const existingTree = await readJsonFile<WorkspaceTree>(TREE_FILE);
  if (!existingTree) {
    await createInitialBlankWorkspace();
  }

  const existingSettings = await readJsonFile<WorkspaceSettings>(SETTINGS_FILE);
  if (!existingSettings) {
    const initialTree = await readJsonFile<WorkspaceTree>(TREE_FILE);
    const firstActive =
      initialTree?.nodes.find((n) => !n.isTrashed && n.parentId === null)?.id ??
      initialTree?.nodes[0]?.id ??
      null;
    await atomicWriteJson(SETTINGS_FILE, {
      theme: 'dark',
      lastActivePageId: firstActive,
    } satisfies WorkspaceSettings);
  }
}

export async function getSettings(): Promise<WorkspaceSettings> {
  const s = await readJsonFile<WorkspaceSettings>(SETTINGS_FILE);
  return s ?? { theme: 'dark', lastActivePageId: null };
}

export async function updateSettings(
  patch: Partial<WorkspaceSettings>
): Promise<WorkspaceSettings> {
  return enqueueFileOperation(`${SETTINGS_FILE}.lock`, async () => {
    const current = await getSettings();
    const updated: WorkspaceSettings = {
      theme: patch.theme ?? current.theme,
      lastActivePageId:
        patch.lastActivePageId !== undefined
          ? patch.lastActivePageId
          : current.lastActivePageId,
    };
    await atomicWriteJson(SETTINGS_FILE, updated);
    return updated;
  });
}

export async function getTree(): Promise<WorkspaceTree> {
  const tree = await readJsonFile<WorkspaceTree>(TREE_FILE);
  if (!tree) {
    await initializeWorkspaceStorage();
    const seeded = await readJsonFile<WorkspaceTree>(TREE_FILE);
    if (!seeded) {
      throw new Error('Failed to initialize workspace tree.json');
    }
    return seeded;
  }
  return tree;
}

async function mutateTree<T>(
  mutator: (tree: WorkspaceTree) => Promise<{ tree: WorkspaceTree; result: T }> | { tree: WorkspaceTree; result: T }
): Promise<T> {
  return enqueueFileOperation(`${TREE_FILE}.mutate`, async () => {
    const current = await getTree();
    const { tree, result } = await mutator(current);
    tree.updatedAt = new Date().toISOString();
    await atomicWriteJson(TREE_FILE, tree);
    return result;
  });
}

export async function getPage(pageId: string): Promise<PageDocument | null> {
  assertValidPageId(pageId);
  const filePath = path.join(PAGES_DIR, `${pageId}.json`);
  return readJsonFile<PageDocument>(filePath);
}

export async function createPage(input: {
  parentId?: string | null;
  title?: string;
  icon?: string;
  cover?: PageCover;
  content?: ProseMirrorNode;
}): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
  const id = generatePageId();
  const now = new Date().toISOString();
  const parentId = input.parentId ?? null;
  const title = input.title !== undefined ? input.title : '';
  const icon = input.icon ?? '';
  const cover: PageCover = input.cover ?? {
    type: 'none',
    value: '',
    focalY: 50,
  };
  const content: ProseMirrorNode = input.content ?? {
    type: 'doc',
    content: [{ type: 'paragraph' }],
  };

  return mutateTree(async (tree) => {
    const siblings = tree.nodes.filter(
      (n) => n.parentId === parentId && !n.isTrashed
    );
    const maxOrder = siblings.reduce((acc, s) => Math.max(acc, s.order), -1);

    const newNode: TreeNodeMeta = {
      id,
      parentId,
      title,
      icon,
      cover,
      order: maxOrder + 1,
      createdAt: now,
      updatedAt: now,
      isTrashed: false,
      trashedAt: null,
    };

    const nextNodes = [...tree.nodes, newNode];
    const page: PageDocument = {
      id,
      title,
      icon,
      cover,
      content,
      plainTextIndex: extractPlainTextIndex(title, content, nextNodes),
      createdAt: now,
      updatedAt: now,
    };

    await atomicWriteJson(path.join(PAGES_DIR, `${id}.json`), page);
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: nextNodes,
      updatedAt: now,
    };
    return { tree: nextTree, result: { page, tree: nextTree } };
  });
}

export async function updatePage(
  pageId: string,
  patch: {
    title?: string;
    icon?: string;
    cover?: PageCover;
    content?: ProseMirrorNode;
  }
): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
  assertValidPageId(pageId);
  const existing = await getPage(pageId);
  if (!existing) {
    throw new Error(`Page ${pageId} not found`);
  }

  const now = new Date().toISOString();
  const nextTitle = patch.title !== undefined ? patch.title : existing.title;
  const nextIcon = patch.icon !== undefined ? patch.icon : existing.icon;
  const nextCover = patch.cover !== undefined ? patch.cover : existing.cover;
  const nextContent =
    patch.content !== undefined ? patch.content : existing.content;

  return mutateTree(async (tree) => {
    const nextNodes = tree.nodes.map((n) =>
      n.id === pageId
        ? {
            ...n,
            title: nextTitle,
            icon: nextIcon,
            cover: nextCover,
            updatedAt: now,
          }
        : n
    );

    const updatedPage: PageDocument = {
      ...existing,
      title: nextTitle,
      icon: nextIcon,
      cover: nextCover,
      content: nextContent,
      plainTextIndex: extractPlainTextIndex(nextTitle, nextContent, nextNodes),
      updatedAt: now,
    };

    await atomicWriteJson(path.join(PAGES_DIR, `${pageId}.json`), updatedPage);
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: nextNodes,
      updatedAt: now,
    };

    return { tree: nextTree, result: { page: updatedPage, tree: nextTree } };
  });
}

export async function duplicatePage(
  sourcePageId: string
): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
  assertValidPageId(sourcePageId);
  const source = await getPage(sourcePageId);
  if (!source) {
    throw new Error(`Source page ${sourcePageId} not found`);
  }

  const newId = generatePageId();
  const now = new Date().toISOString();
  const clonedContent = JSON.parse(
    JSON.stringify(source.content)
  ) as ProseMirrorNode;
  const newTitle = `${source.title || 'Untitled'} (Copy)`;
  const clonedCover: PageCover = { ...source.cover };

  return mutateTree(async (tree) => {
    const sourceMeta = tree.nodes.find((n) => n.id === sourcePageId);
    const parentId = sourceMeta?.parentId ?? null;
    const insertAfterOrder = sourceMeta?.order ?? 0;

    const adjustedNodes = tree.nodes.map((n) => {
      if (n.parentId === parentId && !n.isTrashed && n.order > insertAfterOrder) {
        return { ...n, order: n.order + 1 };
      }
      return n;
    });

    const newMeta: TreeNodeMeta = {
      id: newId,
      parentId,
      title: newTitle,
      icon: source.icon,
      cover: clonedCover,
      order: insertAfterOrder + 1,
      createdAt: now,
      updatedAt: now,
      isTrashed: false,
      trashedAt: null,
    };

    const nextNodes = [...adjustedNodes, newMeta];
    const newPage: PageDocument = {
      id: newId,
      title: newTitle,
      icon: source.icon,
      cover: clonedCover,
      content: clonedContent,
      plainTextIndex: extractPlainTextIndex(newTitle, clonedContent, nextNodes),
      createdAt: now,
      updatedAt: now,
    };

    await atomicWriteJson(path.join(PAGES_DIR, `${newId}.json`), newPage);
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: nextNodes,
      updatedAt: now,
    };

    return { tree: nextTree, result: { page: newPage, tree: nextTree } };
  });
}

function collectDescendantIds(
  nodes: TreeNodeMeta[],
  rootId: string
): Set<string> {
  const result = new Set<string>([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const n of nodes) {
      if (n.parentId && result.has(n.parentId) && !result.has(n.id)) {
        result.add(n.id);
        added = true;
      }
    }
  }
  return result;
}

export async function moveTreeNode(
  nodeId: string,
  newParentId: string | null,
  newIndex: number
): Promise<WorkspaceTree> {
  assertValidPageId(nodeId);
  if (newParentId !== null) {
    assertValidPageId(newParentId);
  }

  return mutateTree((tree) => {
    const target = tree.nodes.find((n) => n.id === nodeId);
    if (!target) {
      throw new Error(`Node ${nodeId} not found`);
    }

    if (newParentId !== null) {
      const descendants = collectDescendantIds(tree.nodes, nodeId);
      if (descendants.has(newParentId)) {
        throw new Error('Cannot move a page inside itself or one of its sub-pages.');
      }
    }

    const oldParentId = target.parentId;
    const now = new Date().toISOString();

    const updatedNodes = tree.nodes.map((n) => ({ ...n }));
    const movingNode = updatedNodes.find((n) => n.id === nodeId)!;
    movingNode.parentId = newParentId;
    movingNode.updatedAt = now;

    // Normalize new parent siblings with exact insertion index
    const newSiblings = updatedNodes
      .filter((n) => !n.isTrashed && n.parentId === newParentId && n.id !== nodeId)
      .sort((a, b) => a.order - b.order);

    const boundedIndex = Math.max(0, Math.min(newIndex, newSiblings.length));
    newSiblings.splice(boundedIndex, 0, movingNode);
    newSiblings.forEach((sib, idx) => {
      sib.order = idx;
    });

    // Normalize old parent siblings if reparented
    if (oldParentId !== newParentId) {
      const oldSiblings = updatedNodes
        .filter((n) => !n.isTrashed && n.parentId === oldParentId)
        .sort((a, b) => a.order - b.order);
      oldSiblings.forEach((sib, idx) => {
        sib.order = idx;
      });
    }

    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: updatedNodes,
      updatedAt: now,
    };
    return { tree: nextTree, result: nextTree };
  });
}

export async function trashPage(nodeId: string): Promise<WorkspaceTree> {
  assertValidPageId(nodeId);
  return mutateTree((tree) => {
    const subtreeIds = collectDescendantIds(tree.nodes, nodeId);
    const now = new Date().toISOString();
    const nextNodes = tree.nodes.map((n) =>
      subtreeIds.has(n.id)
        ? { ...n, isTrashed: true, trashedAt: now, updatedAt: now }
        : n
    );
    const nextTree: WorkspaceTree = { ...tree, nodes: nextNodes, updatedAt: now };
    return { tree: nextTree, result: nextTree };
  });
}

export async function restorePage(nodeId: string): Promise<WorkspaceTree> {
  assertValidPageId(nodeId);
  return mutateTree((tree) => {
    const target = tree.nodes.find((n) => n.id === nodeId);
    if (!target) {
      throw new Error(`Node ${nodeId} not found`);
    }

    const subtreeIds = collectDescendantIds(tree.nodes, nodeId);
    const parentNode = target.parentId
      ? tree.nodes.find((n) => n.id === target.parentId)
      : null;
    const shouldPromoteToRoot = !parentNode || parentNode.isTrashed;
    const now = new Date().toISOString();

    const nextNodes = tree.nodes.map((n) => {
      if (!subtreeIds.has(n.id)) return n;
      if (n.id === nodeId && shouldPromoteToRoot) {
        const rootCount = tree.nodes.filter(
          (r) => !r.isTrashed && r.parentId === null
        ).length;
        return {
          ...n,
          parentId: null,
          order: rootCount,
          isTrashed: false,
          trashedAt: null,
          updatedAt: now,
        };
      }
      return { ...n, isTrashed: false, trashedAt: null, updatedAt: now };
    });

    const nextTree: WorkspaceTree = { ...tree, nodes: nextNodes, updatedAt: now };
    return { tree: nextTree, result: nextTree };
  });
}

export async function permanentlyDeletePage(
  nodeId: string
): Promise<WorkspaceTree> {
  assertValidPageId(nodeId);
  return mutateTree(async (tree) => {
    const subtreeIds = collectDescendantIds(tree.nodes, nodeId);
    for (const id of subtreeIds) {
      const pFile = path.join(PAGES_DIR, `${id}.json`);
      await fs.unlink(pFile).catch(() => undefined);
    }
    const nextNodes = tree.nodes.filter((n) => !subtreeIds.has(n.id));
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: nextNodes,
      updatedAt: new Date().toISOString(),
    };
    return { tree: nextTree, result: nextTree };
  });
}

export async function emptyTrash(): Promise<WorkspaceTree> {
  return mutateTree(async (tree) => {
    const trashedIds = tree.nodes.filter((n) => n.isTrashed).map((n) => n.id);
    for (const id of trashedIds) {
      const pFile = path.join(PAGES_DIR, `${id}.json`);
      await fs.unlink(pFile).catch(() => undefined);
    }
    const nextNodes = tree.nodes.filter((n) => !n.isTrashed);
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: nextNodes,
      updatedAt: new Date().toISOString(),
    };
    return { tree: nextTree, result: nextTree };
  });
}

function buildBreadcrumb(
  nodeId: string,
  nodeMap: Map<string, TreeNodeMeta>
): string[] {
  const trail: string[] = [];
  let cursor = nodeMap.get(nodeId)?.parentId ?? null;
  let guard = 0;
  while (cursor && guard < 32) {
    const ancestor = nodeMap.get(cursor);
    if (!ancestor) break;
    trail.unshift(ancestor.title || 'Untitled');
    cursor = ancestor.parentId;
    guard++;
  }
  return trail;
}

function extractContextSnippet(text: string, queryLower: string, maxLen = 130): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  const idx = normalized.toLowerCase().indexOf(queryLower);
  if (idx === -1) {
    return normalized.length > maxLen
      ? `${normalized.slice(0, maxLen)}…`
      : normalized;
  }
  const start = Math.max(0, idx - 36);
  const end = Math.min(normalized.length, idx + queryLower.length + 74);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < normalized.length ? '…' : '';
  return `${prefix}${normalized.slice(start, end)}${suffix}`;
}

export async function searchWorkspace(
  query: string
): Promise<SearchResultItem[]> {
  const tree = await getTree();
  const activeNodes = tree.nodes.filter((n) => !n.isTrashed);
  const nodeMap = new Map(activeNodes.map((n) => [n.id, n]));
  const q = query.trim().toLowerCase();

  if (!q) {
    return activeNodes
      .slice()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 15)
      .map((n) => ({
        pageId: n.id,
        title: n.title || 'Untitled',
        icon: n.icon,
        breadcrumb: buildBreadcrumb(n.id, nodeMap),
        matchType: 'title' as SearchMatchCategory,
        snippet: 'Recently updated page',
        updatedAt: n.updatedAt,
      }));
  }

  const scored: Array<{ score: number; item: SearchResultItem }> = [];

  for (const meta of activeNodes) {
    const doc = await getPage(meta.id);
    if (!doc) continue;

    const idx = doc.plainTextIndex;
    const titleText = doc.title || 'Untitled';
    let matchType: SearchMatchCategory | null = null;
    let snippet = '';
    let score = 0;

    if (titleText.toLowerCase().includes(q)) {
      matchType = 'title';
      score = titleText.toLowerCase().startsWith(q) ? 120 : 100;
      snippet =
        idx.headings[0] ||
        extractContextSnippet(idx.bodyText, q) ||
        'Matched page title';
    } else {
      const matchedHeading = idx.headings.find((h) =>
        h.toLowerCase().includes(q)
      );
      if (matchedHeading) {
        matchType = 'heading';
        score = 85;
        snippet = extractContextSnippet(matchedHeading, q);
      } else {
        const matchedCode = idx.codeBlocks.find((c) =>
          c.toLowerCase().includes(q)
        );
        if (matchedCode) {
          matchType = 'code';
          score = 70;
          snippet = extractContextSnippet(matchedCode, q);
        } else {
          const matchedMath = idx.mathFormulas.find((m) =>
            m.toLowerCase().includes(q)
          );
          if (matchedMath) {
            matchType = 'math';
            score = 65;
            snippet = `$${extractContextSnippet(matchedMath, q, 90)}$`;
          } else if (idx.bodyText.toLowerCase().includes(q)) {
            matchType = 'body';
            score = 50;
            snippet = extractContextSnippet(idx.bodyText, q);
          }
        }
      }
    }

    if (matchType) {
      scored.push({
        score,
        item: {
          pageId: meta.id,
          title: titleText,
          icon: meta.icon,
          breadcrumb: buildBreadcrumb(meta.id, nodeMap),
          matchType,
          snippet,
          updatedAt: doc.updatedAt,
        },
      });
    }
  }

  return scored
    .sort(
      (a, b) =>
        b.score - a.score || b.item.updatedAt.localeCompare(a.item.updatedAt)
    )
    .slice(0, 30)
    .map((s) => s.item);
}

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
  'text/csv': '.csv',
  'application/zip': '.zip',
  'application/json': '.json',
};

export async function saveUploadedAsset(params: {
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<AssetUploadResponse> {
  const parsed = path.parse(params.originalName || 'upload');
  let ext = parsed.ext.toLowerCase().replace(/[^.a-z0-9]/g, '');
  if (!ext || ext === '.') {
    ext = MIME_TO_EXT[params.mimeType.toLowerCase()] ?? '.bin';
  }

  const sanitizedBase =
    parsed.name
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'asset';

  const filename = `${Date.now()}-${sanitizedBase}${ext}`;
  const fullPath = path.join(ASSETS_DIR, filename);

  await atomicWriteFile(fullPath, params.buffer);

  return {
    filename,
    url: `/assets/${filename}`,
    originalName: params.originalName || filename,
    mimeType: params.mimeType || 'application/octet-stream',
    size: params.buffer.length,
  };
}
