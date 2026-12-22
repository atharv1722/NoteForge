import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DEFAULT_PAGE_PREFERENCES,
  type AssetUploadResponse,
  type ExportedAssetRecord,
  type PageCover,
  type PageDocument,
  type PagePreferences,
  type ProseMirrorNode,
  type SearchMatchCategory,
  type SearchResultItem,
  type StorageStatus,
  type TreeNodeMeta,
  type WorkspaceExportBundle,
  type WorkspaceMeta,
  type WorkspaceTree,
} from '../../shared/types';
import { extractPlainTextIndex } from '../../shared/textExtractor';
import { serializePageToMarkdown } from '../../shared/markdownSerializer';
import type {
  CreatePageInput,
  StorageAdapter,
  UpdatePagePatch,
} from './types';

interface StoredAssetRecord {
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  createdAt: string;
}

interface NoteForgeIdbSchema extends DBSchema {
  kv: {
    key: string;
    value: WorkspaceMeta | WorkspaceTree;
  };
  pages: {
    key: string;
    value: PageDocument;
  };
  assets: {
    key: string;
    value: StoredAssetRecord;
  };
}

const DB_NAME = 'noteforge-workspace-db';
const DB_VERSION = 1;

function generateId(prefix = 'page'): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(16).slice(2, 10);
  return `${prefix}_${ts}_${rand}`;
}

function normalizePrefs(
  prefs?: Partial<PagePreferences> | null,
  fallbackFont: PagePreferences['font'] = 'sans'
): PagePreferences {
  return {
    font: prefs?.font ?? fallbackFont,
    smallText: Boolean(prefs?.smallText ?? DEFAULT_PAGE_PREFERENCES.smallText),
    fullWidth: Boolean(prefs?.fullWidth ?? DEFAULT_PAGE_PREFERENCES.fullWidth),
    locked: Boolean(prefs?.locked ?? DEFAULT_PAGE_PREFERENCES.locked),
    verified: Boolean(prefs?.verified ?? DEFAULT_PAGE_PREFERENCES.verified),
    verifiedAt: prefs?.verifiedAt ?? null,
    spellcheck: prefs?.spellcheck !== false,
  };
}

function createDefaultMeta(firstPageId: string | null): WorkspaceMeta {
  const now = new Date().toISOString();
  const initialTabId = 'tab_initial';
  return {
    version: 1,
    name: 'My Workspace',
    icon: '',
    theme: 'dark',
    defaultFont: 'sans',
    sidebarCollapsed: false,
    openTabs: firstPageId
      ? [
          {
            id: initialTabId,
            target: firstPageId,
            history: [firstPageId],
            historyIndex: 0,
            scrollTop: 0,
          },
        ]
      : [],
    activeTabId: firstPageId ? initialTabId : null,
    updatedAt: now,
  };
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

function extractContextSnippet(
  text: string,
  queryLower: string,
  maxLen = 130
): string {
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
  return `${start > 0 ? '…' : ''}${normalized.slice(start, end)}${
    end < normalized.length ? '…' : ''
  }`;
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function extractAssetFilename(urlOrFilename: string): string | null {
  if (urlOrFilename.startsWith('idb://asset/')) {
    return urlOrFilename.slice('idb://asset/'.length);
  }
  if (urlOrFilename.startsWith('/assets/')) {
    return decodeURIComponent(urlOrFilename.slice('/assets/'.length));
  }
  if (!urlOrFilename.includes('://') && !urlOrFilename.startsWith('data:') && !urlOrFilename.startsWith('blob:')) {
    return urlOrFilename;
  }
  return null;
}

export class IndexedDbAdapter implements StorageAdapter {
  readonly mode = 'indexeddb' as const;
  private dbPromise: Promise<IDBPDatabase<NoteForgeIdbSchema>> | null = null;
  private objectUrlCache = new Map<string, string>();
  private writeQueue: Promise<unknown> = Promise.resolve();

  private enqueueWrite<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.catch(() => undefined).then(() => fn());
    this.writeQueue = next;
    return next;
  }

  private getDb(): Promise<IDBPDatabase<NoteForgeIdbSchema>> {
    if (!this.dbPromise) {
      this.dbPromise = openDB<NoteForgeIdbSchema>(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains('kv')) {
            db.createObjectStore('kv');
          }
          if (!db.objectStoreNames.contains('pages')) {
            db.createObjectStore('pages', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('assets')) {
            db.createObjectStore('assets', { keyPath: 'filename' });
          }
        },
      });
    }
    return this.dbPromise;
  }

  private async seedBlankIfEmpty(): Promise<{
    meta: WorkspaceMeta;
    tree: WorkspaceTree;
    firstPage: PageDocument;
  }> {
    const db = await this.getDb();
    const now = new Date().toISOString();
    const id = generateId('page');
    const emptyCover: PageCover = { type: 'none', value: '', focalY: 50 };
    const emptyContent: ProseMirrorNode = {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };
    const prefs = normalizePrefs(null, 'sans');

    const node: TreeNodeMeta = {
      id,
      parentId: null,
      title: '',
      icon: '',
      cover: emptyCover,
      order: 0,
      isFavorite: false,
      lastOpenedAt: now,
      prefs,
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
      prefs,
      content: emptyContent,
      plainTextIndex: extractPlainTextIndex('', emptyContent, [node]),
      createdAt: now,
      updatedAt: now,
    };

    const tree: WorkspaceTree = {
      version: 1,
      updatedAt: now,
      nodes: [node],
    };

    const meta = createDefaultMeta(id);

    const tx = db.transaction(['kv', 'pages'], 'readwrite');
    await tx.objectStore('pages').put(doc);
    await tx.objectStore('kv').put(tree, 'tree');
    await tx.objectStore('kv').put(meta, 'meta');
    await tx.done;

    return { meta, tree, firstPage: doc };
  }

  async init(): Promise<void> {
    const db = await this.getDb();
    const existingTree = (await db.get('kv', 'tree')) as
      | WorkspaceTree
      | undefined;
    if (!existingTree) {
      await this.seedBlankIfEmpty();
      return;
    }

    const existingMeta = (await db.get('kv', 'meta')) as
      | WorkspaceMeta
      | undefined;
    if (!existingMeta) {
      const firstId =
        existingTree.nodes.find((n) => !n.isTrashed)?.id ?? null;
      await db.put('kv', createDefaultMeta(firstId), 'meta');
    }
  }

  async getStatus(): Promise<StorageStatus> {
    await this.init();
    const db = await this.getDb();
    const [meta, tree, allPages, allAssets] = await Promise.all([
      db.get('kv', 'meta'),
      db.get('kv', 'tree'),
      db.getAll('pages'),
      db.getAll('assets'),
    ]);

    const jsonBytes =
      new TextEncoder().encode(JSON.stringify(meta ?? {})).length +
      new TextEncoder().encode(JSON.stringify(tree ?? {})).length +
      allPages.reduce(
        (sum, p) => sum + new TextEncoder().encode(JSON.stringify(p)).length,
        0
      );

    const assetBytes = allAssets.reduce((sum, a) => sum + (a.size || 0), 0);

    return {
      mode: 'indexeddb',
      label: 'Browser IndexedDB',
      approxBytes: jsonBytes + assetBytes,
      pageCount: allPages.length,
      assetCount: allAssets.length,
    };
  }

  async getMeta(): Promise<WorkspaceMeta> {
    await this.init();
    const db = await this.getDb();
    const meta = (await db.get('kv', 'meta')) as WorkspaceMeta | undefined;
    return meta ?? createDefaultMeta(null);
  }

  async updateMeta(patch: Partial<WorkspaceMeta>): Promise<WorkspaceMeta> {
    const db = await this.getDb();
    const current = await this.getMeta();
    const updated: WorkspaceMeta = {
      ...current,
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
      ...(patch.theme !== undefined ? { theme: patch.theme } : {}),
      ...(patch.defaultFont !== undefined
        ? { defaultFont: patch.defaultFont }
        : {}),
      ...(patch.sidebarCollapsed !== undefined
        ? { sidebarCollapsed: Boolean(patch.sidebarCollapsed) }
        : {}),
      ...(patch.openTabs !== undefined ? { openTabs: patch.openTabs } : {}),
      ...(patch.activeTabId !== undefined
        ? { activeTabId: patch.activeTabId }
        : {}),
      updatedAt: new Date().toISOString(),
    };
    await db.put('kv', updated, 'meta');
    return updated;
  }

  async getTree(): Promise<WorkspaceTree> {
    await this.init();
    const db = await this.getDb();
    const tree = (await db.get('kv', 'tree')) as WorkspaceTree | undefined;
    if (!tree) {
      const seeded = await this.seedBlankIfEmpty();
      return seeded.tree;
    }
    return tree;
  }

  async getPage(pageId: string): Promise<PageDocument> {
    await this.init();
    const db = await this.getDb();
    const page = await db.get('pages', pageId);
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }
    return page;
  }

  async createPage(
    input: CreatePageInput
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const db = await this.getDb();
    const [meta, tree] = await Promise.all([this.getMeta(), this.getTree()]);
    const id = generateId('page');
    const now = new Date().toISOString();
    const parentId = input.parentId ?? null;
    const title = input.title !== undefined ? input.title : '';
    const icon = input.icon ?? '';
    const cover: PageCover = input.cover ?? {
      type: 'none',
      value: '',
      focalY: 50,
    };
    const prefs = normalizePrefs(input.prefs, meta.defaultFont);
    const content: ProseMirrorNode = input.content ?? {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };

    const siblings = tree.nodes.filter(
      (n) => n.parentId === parentId && !n.isTrashed
    );
    const maxOrder = siblings.reduce((acc, s) => Math.max(acc, s.order), -1);

    const newNode: TreeNodeMeta = {
      id,
      parentId,
      pageType: input.pageType ?? (input.database ? 'database' : 'page'),
      title,
      icon,
      cover,
      order: maxOrder + 1,
      isFavorite: Boolean(input.isFavorite),
      lastOpenedAt: now,
      prefs,
      createdAt: now,
      updatedAt: now,
      isTrashed: false,
      trashedAt: null,
    };

    const nextNodes = [...tree.nodes, newNode];
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: nextNodes,
      updatedAt: now,
    };

    const page: PageDocument = {
      id,
      pageType: input.pageType ?? (input.database ? 'database' : 'page'),
      title,
      icon,
      cover,
      prefs,
      content,
      ...(input.database ? { database: input.database } : {}),
      plainTextIndex: extractPlainTextIndex(title, content, nextNodes),
      createdAt: now,
      updatedAt: now,
    };

    const tx = db.transaction(['kv', 'pages'], 'readwrite');
    await tx.objectStore('pages').put(page);
    await tx.objectStore('kv').put(nextTree, 'tree');
    await tx.done;

    return { page, tree: nextTree };
  }

  async updatePage(
    pageId: string,
    patch: UpdatePagePatch
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    return this.enqueueWrite(async () => {
      const db = await this.getDb();
      const [existing, tree] = await Promise.all([
        this.getPage(pageId),
        this.getTree(),
      ]);

    const isTouchOnly =
      patch.lastOpenedAt !== undefined &&
      patch.title === undefined &&
      patch.icon === undefined &&
      patch.cover === undefined &&
      patch.content === undefined &&
      patch.database === undefined &&
      patch.isFavorite === undefined &&
      patch.prefs === undefined &&
      patch.comments === undefined &&
      patch.history === undefined;

    const now = isTouchOnly ? existing.updatedAt : new Date().toISOString();
    const nextTitle = patch.title !== undefined ? patch.title : existing.title;
    const nextIcon = patch.icon !== undefined ? patch.icon : existing.icon;
    const nextCover = patch.cover !== undefined ? patch.cover : existing.cover;
    const nextContent =
      patch.content !== undefined ? patch.content : existing.content;

    const currentNode = tree.nodes.find((n) => n.id === pageId);
    const basePrefs =
      existing.prefs ?? currentNode?.prefs ?? DEFAULT_PAGE_PREFERENCES;
    const nextPrefs = patch.prefs
      ? normalizePrefs({ ...basePrefs, ...patch.prefs }, basePrefs.font)
      : normalizePrefs(basePrefs, basePrefs.font);

    const nextNodes = tree.nodes.map((n) =>
      n.id === pageId
        ? {
            ...n,
            title: nextTitle,
            icon: nextIcon,
            cover: nextCover,
            isFavorite:
              patch.isFavorite !== undefined
                ? Boolean(patch.isFavorite)
                : Boolean(n.isFavorite),
            lastOpenedAt:
              patch.lastOpenedAt !== undefined
                ? patch.lastOpenedAt
                : n.lastOpenedAt ?? null,
            prefs: nextPrefs,
            updatedAt: now,
          }
        : n
    );

    const updatedPage: PageDocument = {
      ...existing,
      title: nextTitle,
      icon: nextIcon,
      cover: nextCover,
      prefs: nextPrefs,
      content: nextContent,
      database: patch.database !== undefined ? patch.database : existing.database,
      comments: patch.comments !== undefined ? patch.comments : existing.comments,
      history: patch.history !== undefined ? patch.history : existing.history,
      plainTextIndex: isTouchOnly
        ? existing.plainTextIndex
        : extractPlainTextIndex(nextTitle, nextContent, nextNodes),
      updatedAt: now,
    };

    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: nextNodes,
      updatedAt: new Date().toISOString(),
    };

    const tx = db.transaction(['kv', 'pages'], 'readwrite');
    if (!isTouchOnly || patch.prefs) {
      await tx.objectStore('pages').put(updatedPage);
    }
    await tx.objectStore('kv').put(nextTree, 'tree');
    await tx.done;

    return { page: updatedPage, tree: nextTree };
    });
  }

  async duplicatePage(
    sourcePageId: string
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const db = await this.getDb();
    const [source, tree] = await Promise.all([
      this.getPage(sourcePageId),
      this.getTree(),
    ]);

    const newId = generateId('page');
    const now = new Date().toISOString();
    const sourceMeta = tree.nodes.find((n) => n.id === sourcePageId);
    const parentId = sourceMeta?.parentId ?? null;
    const insertAfterOrder = sourceMeta?.order ?? 0;
    const newTitle = `${source.title || 'Untitled'} (Copy)`;
    const clonedContent = JSON.parse(
      JSON.stringify(source.content)
    ) as ProseMirrorNode;
    const clonedCover = { ...source.cover };
    const clonedPrefs = normalizePrefs(source.prefs);

    const adjustedNodes = tree.nodes.map((n) =>
      n.parentId === parentId && !n.isTrashed && n.order > insertAfterOrder
        ? { ...n, order: n.order + 1 }
        : n
    );

    const newMeta: TreeNodeMeta = {
      id: newId,
      parentId,
      title: newTitle,
      icon: source.icon,
      cover: clonedCover,
      order: insertAfterOrder + 1,
      isFavorite: false,
      lastOpenedAt: now,
      prefs: clonedPrefs,
      createdAt: now,
      updatedAt: now,
      isTrashed: false,
      trashedAt: null,
    };

    const nextNodes = [...adjustedNodes, newMeta];
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: nextNodes,
      updatedAt: now,
    };

    const newPage: PageDocument = {
      id: newId,
      title: newTitle,
      icon: source.icon,
      cover: clonedCover,
      prefs: clonedPrefs,
      content: clonedContent,
      plainTextIndex: extractPlainTextIndex(newTitle, clonedContent, nextNodes),
      createdAt: now,
      updatedAt: now,
    };

    const tx = db.transaction(['kv', 'pages'], 'readwrite');
    await tx.objectStore('pages').put(newPage);
    await tx.objectStore('kv').put(nextTree, 'tree');
    await tx.done;

    return { page: newPage, tree: nextTree };
  }

  async movePage(
    pageId: string,
    parentId: string | null,
    index: number
  ): Promise<{ tree: WorkspaceTree }> {
    const db = await this.getDb();
    const tree = await this.getTree();
    const target = tree.nodes.find((n) => n.id === pageId);
    if (!target) throw new Error(`Node ${pageId} not found`);

    if (
      parentId !== null &&
      collectDescendantIds(tree.nodes, pageId).has(parentId)
    ) {
      throw new Error(
        'Cannot move a page inside itself or one of its sub-pages.'
      );
    }

    const oldParentId = target.parentId;
    const now = new Date().toISOString();
    const updatedNodes = tree.nodes.map((n) => ({ ...n }));
    const moving = updatedNodes.find((n) => n.id === pageId)!;
    moving.parentId = parentId;
    moving.updatedAt = now;

    const newSiblings = updatedNodes
      .filter((n) => !n.isTrashed && n.parentId === parentId && n.id !== pageId)
      .sort((a, b) => a.order - b.order);
    const bounded = Math.max(0, Math.min(index, newSiblings.length));
    newSiblings.splice(bounded, 0, moving);
    newSiblings.forEach((sib, idx) => {
      sib.order = idx;
    });

    if (oldParentId !== parentId) {
      updatedNodes
        .filter((n) => !n.isTrashed && n.parentId === oldParentId)
        .sort((a, b) => a.order - b.order)
        .forEach((sib, idx) => {
          sib.order = idx;
        });
    }

    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: updatedNodes,
      updatedAt: now,
    };
    await db.put('kv', nextTree, 'tree');
    return { tree: nextTree };
  }

  async trashPage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const db = await this.getDb();
    const tree = await this.getTree();
    const subtreeIds = collectDescendantIds(tree.nodes, pageId);
    const now = new Date().toISOString();
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: tree.nodes.map((n) =>
        subtreeIds.has(n.id)
          ? { ...n, isTrashed: true, trashedAt: now, updatedAt: now }
          : n
      ),
      updatedAt: now,
    };
    await db.put('kv', nextTree, 'tree');
    return { tree: nextTree };
  }

  async restorePage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const db = await this.getDb();
    const tree = await this.getTree();
    const target = tree.nodes.find((n) => n.id === pageId);
    if (!target) throw new Error(`Node ${pageId} not found`);

    const subtreeIds = collectDescendantIds(tree.nodes, pageId);
    const parentNode = target.parentId
      ? tree.nodes.find((n) => n.id === target.parentId)
      : null;
    const promoteToRoot = !parentNode || parentNode.isTrashed;
    const now = new Date().toISOString();

    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: tree.nodes.map((n) => {
        if (!subtreeIds.has(n.id)) return n;
        if (n.id === pageId && promoteToRoot) {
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
      }),
      updatedAt: now,
    };

    await db.put('kv', nextTree, 'tree');
    return { tree: nextTree };
  }

  async permanentlyDeletePage(
    pageId: string
  ): Promise<{ tree: WorkspaceTree }> {
    const db = await this.getDb();
    const tree = await this.getTree();
    const subtreeIds = collectDescendantIds(tree.nodes, pageId);

    const tx = db.transaction(['kv', 'pages'], 'readwrite');
    for (const id of subtreeIds) {
      await tx.objectStore('pages').delete(id);
    }
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: tree.nodes.filter((n) => !subtreeIds.has(n.id)),
      updatedAt: new Date().toISOString(),
    };
    await tx.objectStore('kv').put(nextTree, 'tree');
    await tx.done;

    return { tree: nextTree };
  }

  async emptyTrash(): Promise<{ tree: WorkspaceTree }> {
    const db = await this.getDb();
    const tree = await this.getTree();
    const trashedIds = tree.nodes.filter((n) => n.isTrashed).map((n) => n.id);

    const tx = db.transaction(['kv', 'pages'], 'readwrite');
    for (const id of trashedIds) {
      await tx.objectStore('pages').delete(id);
    }
    const nextTree: WorkspaceTree = {
      ...tree,
      nodes: tree.nodes.filter((n) => !n.isTrashed),
      updatedAt: new Date().toISOString(),
    };
    await tx.objectStore('kv').put(nextTree, 'tree');
    await tx.done;

    return { tree: nextTree };
  }

  async search(query: string): Promise<SearchResultItem[]> {
    const db = await this.getDb();
    const tree = await this.getTree();
    const activeNodes = tree.nodes.filter((n) => !n.isTrashed);
    const nodeMap = new Map(activeNodes.map((n) => [n.id, n]));
    const q = query.trim().toLowerCase();

    if (!q) {
      return activeNodes
        .slice()
        .sort((a, b) =>
          (b.lastOpenedAt || b.updatedAt).localeCompare(
            a.lastOpenedAt || a.updatedAt
          )
        )
        .slice(0, 20)
        .map((n) => ({
          pageId: n.id,
          title: n.title || 'Untitled',
          icon: n.icon,
          breadcrumb: buildBreadcrumb(n.id, nodeMap),
          matchType: 'title' as SearchMatchCategory,
          snippet: '',
          updatedAt: n.updatedAt,
        }));
    }

    const scored: Array<{ score: number; item: SearchResultItem }> = [];
    for (const meta of activeNodes) {
      const doc = await db.get('pages', meta.id);
      if (!doc) continue;

      const idx = doc.plainTextIndex;
      const titleText = doc.title || 'Untitled';
      let matchType: SearchMatchCategory | null = null;
      let snippet = '';
      let score = 0;

      if (titleText.toLowerCase().includes(q)) {
        matchType = 'title';
        score = titleText.toLowerCase().startsWith(q) ? 120 : 100;
        snippet = idx.headings[0] || extractContextSnippet(idx.bodyText, q) || '';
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

  async uploadAsset(file: File): Promise<AssetUploadResponse> {
    const db = await this.getDb();
    const dotIdx = file.name.lastIndexOf('.');
    const baseName = (dotIdx > 0 ? file.name.slice(0, dotIdx) : file.name || 'asset')
      .replace(/[^a-zA-Z0-9_-]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 60) || 'asset';
    const ext = dotIdx > 0 ? file.name.slice(dotIdx).toLowerCase() : '';
    const filename = `${Date.now()}-${baseName}${ext}`;
    const blob = file.slice(0, file.size, file.type || 'application/octet-stream');

    const record: StoredAssetRecord = {
      filename,
      originalName: file.name || filename,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      blob,
      createdAt: new Date().toISOString(),
    };

    await db.put('assets', record);
    const objectUrl = URL.createObjectURL(blob);
    this.objectUrlCache.set(filename, objectUrl);

    return {
      filename,
      url: `idb://asset/${filename}`,
      originalName: record.originalName,
      mimeType: record.mimeType,
      size: record.size,
    };
  }

  async readAsset(urlOrFilename: string): Promise<Blob | null> {
    const filename = extractAssetFilename(urlOrFilename);
    if (!filename) return null;
    const db = await this.getDb();
    const record = await db.get('assets', filename);
    return record?.blob ?? null;
  }

  async resolveAssetUrl(url: string): Promise<string> {
    if (!url) return '';
    const filename = extractAssetFilename(url);
    if (!filename) return url;

    const cached = this.objectUrlCache.get(filename);
    if (cached) return cached;

    const blob = await this.readAsset(filename);
    if (!blob) return url;

    const objectUrl = URL.createObjectURL(blob);
    this.objectUrlCache.set(filename, objectUrl);
    return objectUrl;
  }

  async deleteAsset(urlOrFilename: string): Promise<void> {
    const filename = extractAssetFilename(urlOrFilename);
    if (!filename) return;
    const cached = this.objectUrlCache.get(filename);
    if (cached) {
      URL.revokeObjectURL(cached);
      this.objectUrlCache.delete(filename);
    }
    const db = await this.getDb();
    await db.delete('assets', filename);
  }

  async exportWorkspaceJson(): Promise<WorkspaceExportBundle> {
    const db = await this.getDb();
    const [meta, tree, pages, rawAssets] = await Promise.all([
      this.getMeta(),
      this.getTree(),
      db.getAll('pages'),
      db.getAll('assets'),
    ]);

    const assets: ExportedAssetRecord[] = [];
    for (const a of rawAssets) {
      assets.push({
        filename: a.filename,
        mimeType: a.mimeType,
        size: a.size,
        base64: await blobToBase64(a.blob),
      });
    }

    return {
      format: 'noteforge-workspace-v1',
      exportedAt: new Date().toISOString(),
      meta,
      tree,
      pages,
      assets,
    };
  }

  async downloadWorkspaceJson(): Promise<void> {
    const bundle = await this.exportWorkspaceJson();
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    triggerBlobDownload(blob, `noteforge-workspace-${dateStamp}.json`);
  }

  async importWorkspaceJson(
    bundle: WorkspaceExportBundle
  ): Promise<{ meta: WorkspaceMeta; tree: WorkspaceTree }> {
    if (
      !bundle ||
      bundle.format !== 'noteforge-workspace-v1' ||
      !bundle.tree ||
      !Array.isArray(bundle.tree.nodes) ||
      !Array.isArray(bundle.pages)
    ) {
      throw new Error('Invalid NoteForge workspace JSON backup file.');
    }

    for (const objUrl of this.objectUrlCache.values()) {
      URL.revokeObjectURL(objUrl);
    }
    this.objectUrlCache.clear();

    const remapUrl = (u: string): string => {
      if (u.startsWith('/assets/')) {
        return `idb://asset/${decodeURIComponent(u.slice('/assets/'.length))}`;
      }
      return u;
    };

    const remapNodeAssets = (node: ProseMirrorNode): ProseMirrorNode => {
      const copy: ProseMirrorNode = { ...node };
      if (copy.attrs) {
        const attrs = { ...copy.attrs };
        if (typeof attrs.src === 'string') attrs.src = remapUrl(attrs.src);
        if (typeof attrs.url === 'string') attrs.url = remapUrl(attrs.url);
        copy.attrs = attrs;
      }
      if (copy.content) {
        copy.content = copy.content.map(remapNodeAssets);
      }
      return copy;
    };

    const db = await this.getDb();
    const tx = db.transaction(['kv', 'pages', 'assets'], 'readwrite');
    await tx.objectStore('pages').clear();
    await tx.objectStore('assets').clear();

    for (const asset of bundle.assets ?? []) {
      const blob = base64ToBlob(asset.base64, asset.mimeType);
      await tx.objectStore('assets').put({
        filename: asset.filename,
        originalName: asset.filename,
        mimeType: asset.mimeType,
        size: blob.size,
        blob,
        createdAt: new Date().toISOString(),
      });
    }

    const nextNodes: TreeNodeMeta[] = bundle.tree.nodes.map((n) => ({
      ...n,
      cover: {
        ...n.cover,
        value:
          n.cover.type === 'image' ? remapUrl(n.cover.value) : n.cover.value,
      },
    }));

    for (const p of bundle.pages) {
      const remappedContent = remapNodeAssets(p.content);
      const cleanDoc: PageDocument = {
        ...p,
        cover: {
          ...p.cover,
          value:
            p.cover.type === 'image' ? remapUrl(p.cover.value) : p.cover.value,
        },
        content: remappedContent,
        plainTextIndex: extractPlainTextIndex(
          p.title,
          remappedContent,
          nextNodes
        ),
      };
      await tx.objectStore('pages').put(cleanDoc);
    }

    const nextTree: WorkspaceTree = {
      version: 1,
      updatedAt: new Date().toISOString(),
      nodes: nextNodes,
    };

    const fallbackFirst = nextNodes.find((n) => !n.isTrashed)?.id ?? null;
    const nextMeta: WorkspaceMeta = {
      ...createDefaultMeta(fallbackFirst),
      ...(bundle.meta ?? {}),
      version: 1,
      updatedAt: new Date().toISOString(),
    };

    await tx.objectStore('kv').put(nextTree, 'tree');
    await tx.objectStore('kv').put(nextMeta, 'meta');
    await tx.done;

    return { meta: nextMeta, tree: nextTree };
  }

  async resetWorkspace(): Promise<{
    meta: WorkspaceMeta;
    tree: WorkspaceTree;
    firstPage: PageDocument;
  }> {
    for (const objUrl of this.objectUrlCache.values()) {
      URL.revokeObjectURL(objUrl);
    }
    this.objectUrlCache.clear();

    const db = await this.getDb();
    const tx = db.transaction(['kv', 'pages', 'assets'], 'readwrite');
    await tx.objectStore('kv').clear();
    await tx.objectStore('pages').clear();
    await tx.objectStore('assets').clear();
    await tx.done;

    return this.seedBlankIfEmpty();
  }

  getPrintPageUrl(pageId: string, autoPrint = false): string {
    const baseUrl = import.meta.env.BASE_URL || '/';
    const suffix = autoPrint ? '&autoprint=1' : '';
    return `${baseUrl}?print=${encodeURIComponent(pageId)}${suffix}`;
  }

  async exportPagePdf(
    pageId: string
  ): Promise<{ mode: 'downloaded' | 'fallback-print' }> {
    window.open(this.getPrintPageUrl(pageId, true), '_blank');
    return { mode: 'fallback-print' };
  }

  async exportPageMarkdown(pageId: string): Promise<void> {
    const [page, tree] = await Promise.all([
      this.getPage(pageId),
      this.getTree(),
    ]);
    const markdown = serializePageToMarkdown(page, tree.nodes);
    const filename = `${
      (page.title || 'Untitled')
        .trim()
        .replace(/[<>:"/\\|?*]/g, '')
        .replace(/\s+/g, '_') || 'Untitled'
    }.md`;
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    triggerBlobDownload(blob, filename);
  }
}
