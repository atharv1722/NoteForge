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
} from '../../shared/types';
import { extractPlainTextIndex } from '../../shared/textExtractor';
import { serializePageToMarkdown } from '../../shared/markdownSerializer';
import seededTreeRaw from '../../workspace_data/tree.json';
import seededSettingsRaw from '../../workspace_data/settings.json';

const STORAGE_KEY = 'noteforge_gh_pages_demo_v1';

interface DemoState {
  tree: WorkspaceTree;
  settings: WorkspaceSettings;
  pages: Record<string, PageDocument>;
}

const seededPageModules = import.meta.glob<PageDocument>(
  '../../workspace_data/pages/*.json',
  { eager: true, import: 'default' }
);

function rewriteAssetUrlsInNode(node: ProseMirrorNode, baseUrl: string): ProseMirrorNode {
  const next: ProseMirrorNode = { ...node };
  if (next.attrs) {
    const attrs = { ...next.attrs };
    if (typeof attrs.src === 'string' && attrs.src.startsWith('/assets/')) {
      attrs.src = `${baseUrl}${attrs.src.slice(1)}`;
    }
    if (typeof attrs.url === 'string' && attrs.url.startsWith('/assets/')) {
      attrs.url = `${baseUrl}${attrs.url.slice(1)}`;
    }
    next.attrs = attrs;
  }
  if (next.content) {
    next.content = next.content.map((child) => rewriteAssetUrlsInNode(child, baseUrl));
  }
  return next;
}

function rewriteCoverUrl(cover: PageCover, baseUrl: string): PageCover {
  if (cover.type === 'image' && cover.value.startsWith('/assets/')) {
    return { ...cover, value: `${baseUrl}${cover.value.slice(1)}` };
  }
  return { ...cover };
}

function createInitialState(): DemoState {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const rawTree = JSON.parse(JSON.stringify(seededTreeRaw)) as WorkspaceTree;
  const rawSettings = JSON.parse(JSON.stringify(seededSettingsRaw)) as WorkspaceSettings;

  const pages: Record<string, PageDocument> = {};
  for (const mod of Object.values(seededPageModules)) {
    const cloned = JSON.parse(JSON.stringify(mod)) as PageDocument;
    cloned.cover = rewriteCoverUrl(cloned.cover, baseUrl);
    cloned.content = rewriteAssetUrlsInNode(cloned.content, baseUrl);
    pages[cloned.id] = cloned;
  }

  rawTree.nodes = rawTree.nodes.map((node) => ({
    ...node,
    cover: rewriteCoverUrl(node.cover, baseUrl),
  }));

  return {
    tree: rawTree,
    settings: rawSettings,
    pages,
  };
}

let memoryState: DemoState | null = null;

function getState(): DemoState {
  if (memoryState) return memoryState;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as DemoState;
      if (parsed?.tree?.nodes && parsed?.pages) {
        memoryState = parsed;
        return memoryState;
      }
    }
  } catch {
    // ignore storage read errors
  }
  memoryState = createInitialState();
  return memoryState;
}

function persistState(state: DemoState): void {
  memoryState = state;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors in demo mode
  }
}

function collectDescendantIds(nodes: TreeNodeMeta[], rootId: string): Set<string> {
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

function buildBreadcrumb(nodeId: string, nodeMap: Map<string, TreeNodeMeta>): string[] {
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
    return normalized.length > maxLen ? `${normalized.slice(0, maxLen)}…` : normalized;
  }
  const start = Math.max(0, idx - 36);
  const end = Math.min(normalized.length, idx + queryLower.length + 74);
  return `${start > 0 ? '…' : ''}${normalized.slice(start, end)}${end < normalized.length ? '…' : ''}`;
}

export function getStaticPrintUrl(pageId: string, autoPrint = false): string {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const suffix = autoPrint ? '&autoprint=1' : '';
  return `${baseUrl}?print=${encodeURIComponent(pageId)}${suffix}`;
}

export const staticApiClient = {
  async getSettings(): Promise<WorkspaceSettings> {
    return { ...getState().settings };
  },

  async updateSettings(patch: Partial<WorkspaceSettings>): Promise<WorkspaceSettings> {
    const state = getState();
    state.settings = {
      theme: patch.theme ?? state.settings.theme,
      lastActivePageId:
        patch.lastActivePageId !== undefined
          ? patch.lastActivePageId
          : state.settings.lastActivePageId,
    };
    persistState(state);
    return { ...state.settings };
  },

  async getTree(): Promise<WorkspaceTree> {
    return JSON.parse(JSON.stringify(getState().tree)) as WorkspaceTree;
  },

  async getPage(pageId: string): Promise<PageDocument> {
    const page = getState().pages[pageId];
    if (!page) {
      throw new Error(`Page ${pageId} not found`);
    }
    return JSON.parse(JSON.stringify(page)) as PageDocument;
  },

  async createPage(input: {
    parentId?: string | null;
    title?: string;
    icon?: string;
    cover?: PageCover;
    content?: ProseMirrorNode;
  }): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const state = getState();
    const id = `page_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 8)}`;
    const now = new Date().toISOString();
    const parentId = input.parentId ?? null;
    const title = input.title !== undefined ? input.title : 'Untitled';
    const icon = input.icon ?? '📝';
    const cover: PageCover = input.cover ?? { type: 'none', value: '', focalY: 50 };
    const content: ProseMirrorNode = input.content ?? {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };

    const siblings = state.tree.nodes.filter((n) => n.parentId === parentId && !n.isTrashed);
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

    state.tree.nodes = [...state.tree.nodes, newNode];
    state.tree.updatedAt = now;

    const page: PageDocument = {
      id,
      title,
      icon,
      cover,
      content,
      plainTextIndex: extractPlainTextIndex(title, content, state.tree.nodes),
      createdAt: now,
      updatedAt: now,
    };

    state.pages[id] = page;
    persistState(state);
    return {
      page: JSON.parse(JSON.stringify(page)) as PageDocument,
      tree: JSON.parse(JSON.stringify(state.tree)) as WorkspaceTree,
    };
  },

  async updatePage(
    pageId: string,
    patch: {
      title?: string;
      icon?: string;
      cover?: PageCover;
      content?: ProseMirrorNode;
    }
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const state = getState();
    const existing = state.pages[pageId];
    if (!existing) throw new Error(`Page ${pageId} not found`);

    const now = new Date().toISOString();
    const nextTitle = patch.title !== undefined ? patch.title : existing.title;
    const nextIcon = patch.icon !== undefined ? patch.icon : existing.icon;
    const nextCover = patch.cover !== undefined ? patch.cover : existing.cover;
    const nextContent = patch.content !== undefined ? patch.content : existing.content;

    state.tree.nodes = state.tree.nodes.map((n) =>
      n.id === pageId
        ? { ...n, title: nextTitle, icon: nextIcon, cover: nextCover, updatedAt: now }
        : n
    );
    state.tree.updatedAt = now;

    const updated: PageDocument = {
      ...existing,
      title: nextTitle,
      icon: nextIcon,
      cover: nextCover,
      content: nextContent,
      plainTextIndex: extractPlainTextIndex(nextTitle, nextContent, state.tree.nodes),
      updatedAt: now,
    };
    state.pages[pageId] = updated;
    persistState(state);
    return {
      page: JSON.parse(JSON.stringify(updated)) as PageDocument,
      tree: JSON.parse(JSON.stringify(state.tree)) as WorkspaceTree,
    };
  },

  async duplicatePage(
    sourcePageId: string
  ): Promise<{ page: PageDocument; tree: WorkspaceTree }> {
    const state = getState();
    const source = state.pages[sourcePageId];
    if (!source) throw new Error(`Source page ${sourcePageId} not found`);

    const newId = `page_${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 8)}`;
    const now = new Date().toISOString();
    const sourceMeta = state.tree.nodes.find((n) => n.id === sourcePageId);
    const parentId = sourceMeta?.parentId ?? null;
    const insertAfterOrder = sourceMeta?.order ?? 0;
    const newTitle = `${source.title || 'Untitled'} (Copy)`;
    const clonedContent = JSON.parse(JSON.stringify(source.content)) as ProseMirrorNode;
    const clonedCover = { ...source.cover };

    state.tree.nodes = state.tree.nodes.map((n) =>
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
      createdAt: now,
      updatedAt: now,
      isTrashed: false,
      trashedAt: null,
    };
    state.tree.nodes.push(newMeta);
    state.tree.updatedAt = now;

    const newPage: PageDocument = {
      id: newId,
      title: newTitle,
      icon: source.icon,
      cover: clonedCover,
      content: clonedContent,
      plainTextIndex: extractPlainTextIndex(newTitle, clonedContent, state.tree.nodes),
      createdAt: now,
      updatedAt: now,
    };
    state.pages[newId] = newPage;
    persistState(state);

    return {
      page: JSON.parse(JSON.stringify(newPage)) as PageDocument,
      tree: JSON.parse(JSON.stringify(state.tree)) as WorkspaceTree,
    };
  },

  async movePage(
    pageId: string,
    parentId: string | null,
    index: number
  ): Promise<{ tree: WorkspaceTree }> {
    const state = getState();
    const target = state.tree.nodes.find((n) => n.id === pageId);
    if (!target) throw new Error(`Node ${pageId} not found`);
    if (parentId !== null && collectDescendantIds(state.tree.nodes, pageId).has(parentId)) {
      throw new Error('Cannot move a page inside itself or one of its sub-pages.');
    }

    const oldParentId = target.parentId;
    const now = new Date().toISOString();
    target.parentId = parentId;
    target.updatedAt = now;

    const newSiblings = state.tree.nodes
      .filter((n) => !n.isTrashed && n.parentId === parentId && n.id !== pageId)
      .sort((a, b) => a.order - b.order);
    const bounded = Math.max(0, Math.min(index, newSiblings.length));
    newSiblings.splice(bounded, 0, target);
    newSiblings.forEach((sib, idx) => {
      sib.order = idx;
    });

    if (oldParentId !== parentId) {
      state.tree.nodes
        .filter((n) => !n.isTrashed && n.parentId === oldParentId)
        .sort((a, b) => a.order - b.order)
        .forEach((sib, idx) => {
          sib.order = idx;
        });
    }

    state.tree.updatedAt = now;
    persistState(state);
    return { tree: JSON.parse(JSON.stringify(state.tree)) as WorkspaceTree };
  },

  async trashPage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const state = getState();
    const subtreeIds = collectDescendantIds(state.tree.nodes, pageId);
    const now = new Date().toISOString();
    state.tree.nodes = state.tree.nodes.map((n) =>
      subtreeIds.has(n.id) ? { ...n, isTrashed: true, trashedAt: now, updatedAt: now } : n
    );
    state.tree.updatedAt = now;
    persistState(state);
    return { tree: JSON.parse(JSON.stringify(state.tree)) as WorkspaceTree };
  },

  async restorePage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const state = getState();
    const target = state.tree.nodes.find((n) => n.id === pageId);
    if (!target) throw new Error(`Node ${pageId} not found`);

    const subtreeIds = collectDescendantIds(state.tree.nodes, pageId);
    const parentNode = target.parentId
      ? state.tree.nodes.find((n) => n.id === target.parentId)
      : null;
    const promoteToRoot = !parentNode || parentNode.isTrashed;
    const now = new Date().toISOString();

    state.tree.nodes = state.tree.nodes.map((n) => {
      if (!subtreeIds.has(n.id)) return n;
      if (n.id === pageId && promoteToRoot) {
        const rootCount = state.tree.nodes.filter((r) => !r.isTrashed && r.parentId === null).length;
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
    state.tree.updatedAt = now;
    persistState(state);
    return { tree: JSON.parse(JSON.stringify(state.tree)) as WorkspaceTree };
  },

  async permanentlyDeletePage(pageId: string): Promise<{ tree: WorkspaceTree }> {
    const state = getState();
    const subtreeIds = collectDescendantIds(state.tree.nodes, pageId);
    for (const id of subtreeIds) {
      delete state.pages[id];
    }
    state.tree.nodes = state.tree.nodes.filter((n) => !subtreeIds.has(n.id));
    state.tree.updatedAt = new Date().toISOString();
    persistState(state);
    return { tree: JSON.parse(JSON.stringify(state.tree)) as WorkspaceTree };
  },

  async emptyTrash(): Promise<{ tree: WorkspaceTree }> {
    const state = getState();
    for (const n of state.tree.nodes) {
      if (n.isTrashed) delete state.pages[n.id];
    }
    state.tree.nodes = state.tree.nodes.filter((n) => !n.isTrashed);
    state.tree.updatedAt = new Date().toISOString();
    persistState(state);
    return { tree: JSON.parse(JSON.stringify(state.tree)) as WorkspaceTree };
  },

  async search(query: string): Promise<SearchResultItem[]> {
    const state = getState();
    const activeNodes = state.tree.nodes.filter((n) => !n.isTrashed);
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
      const doc = state.pages[meta.id];
      if (!doc) continue;
      const idx = doc.plainTextIndex;
      const titleText = doc.title || 'Untitled';
      let matchType: SearchMatchCategory | null = null;
      let snippet = '';
      let score = 0;

      if (titleText.toLowerCase().includes(q)) {
        matchType = 'title';
        score = titleText.toLowerCase().startsWith(q) ? 120 : 100;
        snippet = idx.headings[0] || extractContextSnippet(idx.bodyText, q) || 'Matched page title';
      } else {
        const matchedHeading = idx.headings.find((h) => h.toLowerCase().includes(q));
        if (matchedHeading) {
          matchType = 'heading';
          score = 85;
          snippet = extractContextSnippet(matchedHeading, q);
        } else {
          const matchedCode = idx.codeBlocks.find((c) => c.toLowerCase().includes(q));
          if (matchedCode) {
            matchType = 'code';
            score = 70;
            snippet = extractContextSnippet(matchedCode, q);
          } else {
            const matchedMath = idx.mathFormulas.find((m) => m.toLowerCase().includes(q));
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
      .sort((a, b) => b.score - a.score || b.item.updatedAt.localeCompare(a.item.updatedAt))
      .slice(0, 30)
      .map((s) => s.item);
  },

  async uploadAsset(file: File): Promise<AssetUploadResponse> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });

    return {
      filename: file.name || 'upload',
      url: dataUrl,
      originalName: file.name || 'upload',
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
    };
  },

  async exportPdf(pageId: string): Promise<{ mode: 'downloaded' | 'fallback-print' }> {
    window.open(getStaticPrintUrl(pageId, true), '_blank');
    return { mode: 'fallback-print' };
  },

  downloadMarkdown(pageId: string): void {
    const state = getState();
    const page = state.pages[pageId];
    if (!page) return;
    const markdown = serializePageToMarkdown(page, state.tree.nodes);
    const filename =
      (page.title || 'Untitled')
        .trim()
        .replace(/[<>:"/\\|?*]/g, '')
        .replace(/\s+/g, '_') + '.md';

    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },

  downloadBackupZip(): void {
    const state = getState();
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `noteforge-demo-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
};
